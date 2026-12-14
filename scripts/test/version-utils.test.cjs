const test = require("node:test");
const assert = require("node:assert/strict");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const {
  formatVersion,
  getBuildIdentity,
  getCurrentCommitHash,
  getFormattedVersion,
  getNextVersion,
  isWorkingTreeDirty,
  parseVersion,
  readReleaseStage,
  readVersion,
  assertCleanReleaseBuild,
} = require("../../version-utils.cjs");

test("formats the visible version as major.minor without a build suffix", () => {
  assert.equal(formatVersion({ major: 24, minor: 3, suffix: "" }), "v24.3");
  assert.equal(formatVersion({ major: 24, minor: 9, suffix: "-dev" }), "v24.9-dev");
  assert.equal(getFormattedVersion(), `v${readVersion()}`);
});

test("accepts and preserves the explicit dev version suffix", () => {
  const previous = process.env.SALARYMAN_VERSION;
  try {
    process.env.SALARYMAN_VERSION = "24.9-dev";
    assert.equal(readVersion(), "24.9-dev");
    assert.equal(getFormattedVersion(), "v24.9-dev");
    assert.equal(getBuildIdentity({ channel: "PTU", commitHash: "abc", dirty: false }).label, `${readReleaseStage()} v24.9-dev`);
    assert.equal(getNextVersion("24.9-dev"), "25.0-dev");
  } finally {
    if (previous === undefined) delete process.env.SALARYMAN_VERSION;
    else process.env.SALARYMAN_VERSION = previous;
  }
});

test("allows deployments to pin different visible versions", () => {
  const previous = process.env.SALARYMAN_VERSION;
  try {
    process.env.SALARYMAN_VERSION = "24.7";
    assert.equal(readVersion(), "24.7");
    assert.equal(getBuildIdentity({ channel: "PTU", commitHash: "abc", dirty: false }).label, `${readReleaseStage()} v24.7`);
    process.env.SALARYMAN_VERSION = "not-a-version";
    assert.throws(() => readVersion(), /Invalid SALARYMAN_VERSION/);
  } finally {
    if (previous === undefined) delete process.env.SALARYMAN_VERSION;
    else process.env.SALARYMAN_VERSION = previous;
  }
});

test("advances minor versions and rolls over at ten", () => {
  assert.equal(getNextVersion("24.3"), "24.4");
  assert.equal(getNextVersion("24.9"), "25.0");
});

test("preserves an intentional letter suffix when advancing", () => {
  assert.equal(getNextVersion("24.9a"), "25.0a");
});

test("leaves an invalid version unchanged", () => {
  assert.equal(getNextVersion("release"), "release");
});

test("public build labels show the shared release stage and version only", () => {
  const commitHash = "1234567890abcdef1234567890abcdef12345678";
  const ptu = getBuildIdentity({ channel: "ptu", commitHash, dirty: false });
  const pu = getBuildIdentity({ channel: "pu", commitHash, dirty: false });

  assert.equal(ptu.version, pu.version);
  assert.equal(ptu.stage, readReleaseStage());
  assert.equal(ptu.revision, "12345678");
  assert.equal(pu.revision, ptu.revision);
  assert.equal(ptu.label, `${readReleaseStage()} v${readVersion()}`);
  assert.equal(pu.label, ptu.label);
});

test("keeps dirty metadata internal and rejects uncommitted release builds", () => {
  const dirty = getBuildIdentity({
    channel: "PU",
    commitHash: "abcdef1234567890",
    dirty: true,
  });

  assert.equal(dirty.revision, "abcdef12-dirty");
  assert.equal(dirty.label, `${readReleaseStage()} v${readVersion()}`);
  assert.throws(() => assertCleanReleaseBuild(dirty), /dirty worktree.*Commit before publishing/i);
  assert.equal(assertCleanReleaseBuild(getBuildIdentity({
    channel: "DEV",
    commitHash: "abcdef1234567890",
    dirty: true,
  })).dirty, true);
  assert.throws(
    () => getBuildIdentity({ channel: "production", commitHash: "abcdef1234567890", dirty: false }),
    /Use DEV, PTU, or PU/,
  );
  assert.throws(
    () => assertCleanReleaseBuild(getBuildIdentity({ channel: "PTU", commitHash: null, dirty: false })),
    /without a Git commit.*Commit before publishing/i,
  );
});

test("uses the caller-provided channel only when no environment override exists", () => {
  const channel = getBuildIdentity({
    defaultChannel: "PTU",
    commitHash: "abcdef1234567890",
    dirty: false,
  });

  assert.equal(channel.channel, "PTU");
  assert.equal(channel.label, `${readReleaseStage()} v${readVersion()}`);
});

test("falls back to RENDER_GIT_COMMIT or SOURCE_COMMIT as a clean build when git is unavailable", () => {
  const noGitDir = mkdtempSync(path.join(tmpdir(), "salaryman-nogit-"));
  const prevRender = process.env.RENDER_GIT_COMMIT;
  const prevSource = process.env.SOURCE_COMMIT;
  const prevChannel = process.env.SALARYMAN_CHANNEL;
  try {
    delete process.env.RENDER_GIT_COMMIT;
    delete process.env.SOURCE_COMMIT;
    process.env.SALARYMAN_CHANNEL = "PTU";

    assert.equal(getCurrentCommitHash({ cwd: noGitDir }), null);
    assert.equal(isWorkingTreeDirty({ cwd: noGitDir }), false);

    process.env.RENDER_GIT_COMMIT = "deadbeef1234567890abcdef1234567890abcdef";
    const renderIdentity = assertCleanReleaseBuild(getBuildIdentity({ cwd: noGitDir, defaultChannel: "PU" }));
    assert.equal(renderIdentity.channel, "PTU");
    assert.equal(renderIdentity.commitHash, "deadbeef1234567890abcdef1234567890abcdef");
    assert.equal(renderIdentity.dirty, false);
    assert.equal(renderIdentity.revision, "deadbeef");

    delete process.env.RENDER_GIT_COMMIT;
    process.env.SOURCE_COMMIT = "cafebabe9876543210";
    const sourceIdentity = assertCleanReleaseBuild(getBuildIdentity({ cwd: noGitDir, defaultChannel: "PU" }));
    assert.equal(sourceIdentity.commitHash, "cafebabe9876543210");
    assert.equal(sourceIdentity.dirty, false);
    assert.equal(sourceIdentity.revision, "cafebabe");
  } finally {
    if (prevRender === undefined) delete process.env.RENDER_GIT_COMMIT;
    else process.env.RENDER_GIT_COMMIT = prevRender;
    if (prevSource === undefined) delete process.env.SOURCE_COMMIT;
    else process.env.SOURCE_COMMIT = prevSource;
    if (prevChannel === undefined) delete process.env.SALARYMAN_CHANNEL;
    else process.env.SALARYMAN_CHANNEL = prevChannel;
    rmSync(noGitDir, { recursive: true, force: true });
  }
});
