const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

function generateNotes(t, tag) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pitty-release-note-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const script = path.join(__dirname, "..", ".github", "scripts", "generate-release-note.js");
  execFileSync(process.execPath, [script], {
    cwd: tmp,
    env: { ...process.env, GITHUB_REF_NAME: tag, GITHUB_REPOSITORY: "aenerv7/PiTTY" },
    stdio: "pipe",
  });
  return fs.readFileSync(path.join(tmp, "release_notes.md"), "utf8");
}

test("release notes link only to the two PiTTY installers", (t) => {
  const notes = generateNotes(t, "v1.2.3");
  const base = "https://github.com/aenerv7/PiTTY/releases/download/v1.2.3";
  assert.deepEqual(notes.match(/https:\/\/github\.com\/[^)\s]+/g).sort(), [
    `${base}/PiTTY-1.2.3-mac-arm64.dmg`,
    `${base}/PiTTY-1.2.3-win-x64.exe`,
  ]);
  assert.doesNotMatch(notes, /Netcatty|SignPath|Intel|Linux|Release Highlights/);
});

test("release-specific highlights precede downloads", (t) => {
  const highlights = fs.readFileSync(path.join(__dirname, "..", ".github", "release-notes", "v1.1.84.md"), "utf8").trim();
  const notes = generateNotes(t, "v1.1.84");
  assert.ok(notes.startsWith(`${highlights}\n\n## Downloads`));
  assert.match(notes, /releases\/download\/v1\.1\.84\/PiTTY-1\.1\.84-win-x64\.exe/);
});
