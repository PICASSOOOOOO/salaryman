const { readFileSync, writeFileSync, existsSync } = require("fs");
const path = require("path");

const VERSION_FILE = path.resolve(__dirname, "VERSION");
const RELEASE_STAGE_FILE = path.resolve(__dirname, "RELEASE_STAGE");
const BETA_FROM_MAJOR = 100;
const CHANGELOG_FILE = path.resolve(__dirname, "CHANGELOG.json");
const CHANGELOG_MIRROR = path.resolve(__dirname, "artifacts/interview-helper/src/changelog.json");

function readVersion() {
  const configuredVersion = process.env.SALARYMAN_VERSION?.trim();
  if (configuredVersion) {
    if (!parseVersion(configuredVersion)) {
      throw new Error(`Invalid SALARYMAN_VERSION "${configuredVersion}". Use major.minor with an optional letter suffix.`);
    }
    return configuredVersion;
  }
  try {
    return readFileSync(VERSION_FILE, "utf-8").trim();
  } catch {
    return "1.0a";
  }
}

function parseVersion(raw) {
  const match = raw.match(/^(\d+)\.(\d+)(-dev|[a-z]*)$/i);
  if (!match) return null;
  return { major: parseInt(match[1], 10), minor: parseInt(match[2], 10), suffix: match[3] };
}

function formatVersion(parsed) {
  return `v${parsed.major}.${parsed.minor}${parsed.suffix}`;
}

function getFormattedVersion() {
  const raw = readVersion();
  const parsed = parseVersion(raw);
  return parsed ? formatVersion(parsed) : `v${raw}`;
}

function readReleaseStage(channel) {
  const stage = readFileSync(RELEASE_STAGE_FILE, "utf-8").trim().toUpperCase();
  if (!["ALPHA", "BETA"].includes(stage)) {
    throw new Error(`Invalid release stage "${stage}". Use ALPHA or BETA.`);
  }
  // BETA begins at v100, and only on the live site (user, Dec 17, 2026: "mark beta at 100v"; "it's only beta when
  // it's on the live site, not the test site"); the test build always reads ALPHA
  if (channel !== "PU") return "ALPHA";
  try {
    const major = parseInt(String(readFileSync(path.resolve(__dirname, "VERSION"), "utf-8")).trim().split(".")[0], 10);
    if (stage === "ALPHA" && major >= BETA_FROM_MAJOR) return "BETA";
  } catch { /* no VERSION file: keep the stage as written */ }
  return stage;
}

function normalizeBuildChannel(value, fallback = "DEV") {
  const channel = typeof value === "string" && value.trim()
    ? value.trim().toUpperCase()
    : fallback;
  if (!["DEV", "PTU", "PU"].includes(channel)) {
    throw new Error(`Invalid SALARYMAN_CHANNEL "${channel}". Use DEV, PTU, or PU.`);
  }
  return channel;
}

function readChangelog() {
  try {
    if (!existsSync(CHANGELOG_FILE)) return [];
    return JSON.parse(readFileSync(CHANGELOG_FILE, "utf-8"));
  } catch {
    return [];
  }
}

function getCurrentCommitHash(options = {}) {
  try {
    const { execSync } = require("child_process");
    return execSync("git rev-parse HEAD", {
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
      ...(options.cwd ? { cwd: options.cwd } : {}),
    }).trim();
  } catch {
    const fallback = (
      process.env.RENDER_GIT_COMMIT ||
      process.env.SOURCE_COMMIT ||
      ""
    ).trim();
    return fallback || null;
  }
}

function isWorkingTreeDirty(options = {}) {
  try {
    const { execSync } = require("child_process");
    return Boolean(execSync("git status --porcelain", {
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
      ...(options.cwd ? { cwd: options.cwd } : {}),
    }).trim());
  } catch {
    return false;
  }
}

function getBuildIdentity(options = {}) {
  const channel = normalizeBuildChannel(
    options.channel ?? process.env.SALARYMAN_CHANNEL,
    options.defaultChannel ?? "DEV",
  );
  const commitHash = Object.prototype.hasOwnProperty.call(options, "commitHash")
    ? options.commitHash
    : getCurrentCommitHash(options);
  const dirty = Object.prototype.hasOwnProperty.call(options, "dirty")
    ? options.dirty
    : isWorkingTreeDirty(options);
  const stage = readReleaseStage(channel);
  const version = getFormattedVersion();
  const revision = `${commitHash ? String(commitHash).slice(0, 8) : "local"}${dirty ? "-dirty" : ""}`;
  return {
    version,
    stage,
    channel,
    revision,
    commitHash: commitHash ? String(commitHash) : null,
    dirty,
    label: `${stage} ${version}`,
  };
}

function assertCleanReleaseBuild(identity) {
  if (identity.channel === "DEV") return identity;
  if (!identity.commitHash) {
    throw new Error(`Refusing ${identity.channel} release build without a Git commit. Commit before publishing.`);
  }
  if (identity.dirty) {
    throw new Error(`Refusing ${identity.channel} release build from a dirty worktree. Commit before publishing.`);
  }
  return identity;
}

const NOISE_PATTERNS = [
  /^published/i,
  /^publish/i,
  /^merge\b/i,
  /^bump\b/i,
  /^version\b/i,
  /^fix typo/i,
  /^lint/i,
  /^format/i,
  /^chore/i,
  /^wip\b/i,
  /^minor/i,
  /^cleanup/i,
  /^clean up/i,
  /^refactor/i,
  /^revert/i,
  /^update.*package/i,
  /^update.*depend/i,
  /^update.*config/i,
  /^automatically\b/i,
  /checkpoint/i,
  /^\s*$/,
];

function isFeatureCommit(msg) {
  return !NOISE_PATTERNS.some((rx) => rx.test(msg));
}

function cleanCommitMessage(msg) {
  return msg
    .replace(/^(add|implement|create|build|introduce|enable|wire up)\s+/i, (m) => m.charAt(0).toUpperCase() + m.slice(1))
    .replace(/\s+/g, " ")
    .trim();
}

function getChangelogSummary(sinceCommitHash) {
  try {
    const { execSync } = require("child_process");
    const cmd = sinceCommitHash
      ? `git log --oneline --no-merges ${sinceCommitHash}..HEAD`
      : `git log --oneline --no-merges -20`;
    const log = execSync(cmd, { encoding: "utf-8", stdio: ["pipe", "pipe", "pipe"] });
    const lines = log.trim().split("\n").filter(Boolean);
    const summaries = lines
      .map((l) => l.replace(/^[a-f0-9]+\s+/, "").trim())
      .filter((l) => l.length > 10 && l.length < 80)
      .filter(isFeatureCommit)
      .map(cleanCommitMessage)
      .slice(0, 5);
    if (summaries.length > 0) return summaries;
  } catch {
  }
  return ["Performance and stability improvements"];
}

function addChangelogEntry(versionRaw) {
  const changelog = readChangelog();
  const parsed = parseVersion(versionRaw);
  const versionStr = parsed ? formatVersion(parsed) : versionRaw;

  if (changelog.some((e) => e.version === versionStr)) {
    return;
  }

  const prevEntry = changelog.length > 0 ? changelog[changelog.length - 1] : null;
  const sinceHash = prevEntry && prevEntry.commitHash ? prevEntry.commitHash : null;

  const today = new Date().toISOString().split("T")[0];
  const currentHash = getCurrentCommitHash();
  const changes = getChangelogSummary(sinceHash);

  changelog.push({ version: versionStr, date: today, commitHash: currentHash, changes });
  const json = JSON.stringify(changelog, null, 2) + "\n";
  writeFileSync(CHANGELOG_FILE, json, "utf-8");
  try { writeFileSync(CHANGELOG_MIRROR, json, "utf-8"); } catch {}
}

function getNextVersion(raw) {
  const parsed = parseVersion(raw);
  if (!parsed) return raw;
  parsed.minor += 1;
  if (parsed.minor >= 10) { parsed.minor = 0; parsed.major += 1; }
  return `${parsed.major}.${parsed.minor}${parsed.suffix}`;
}

function bumpVersion() {
  const raw = readVersion();
  const next = getNextVersion(raw);
  if (next === raw) return raw;
  writeFileSync(VERSION_FILE, `${next}\n`, "utf-8");
  addChangelogEntry(next);
  return next;
}

module.exports = {
  readVersion,
  parseVersion,
  formatVersion,
  getFormattedVersion,
  readReleaseStage,
  getCurrentCommitHash,
  isWorkingTreeDirty,
  getBuildIdentity,
  assertCleanReleaseBuild,
  getNextVersion,
  bumpVersion,
  readChangelog,
};
