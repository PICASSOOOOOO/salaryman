const test = require("node:test");
const assert = require("node:assert/strict");
const {
  formatVersion,
  getBuildIdentity,
  getFormattedVersion,
  getNextVersion,
  parseVersion,
  readReleaseStage,
  readVersion,
  assertCleanReleaseBuild,
} = require("../../version-utils.cjs");

test("formats the visible version as major.minor without a build suffix", () => {
  assert.equal(formatVersion({ major: 24, minor: 3, suffix: "" }), "v24.3");
  assert.equal(getFormattedVersion(), `v${readVersion()}`);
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
