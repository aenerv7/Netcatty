const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { verifyArtifacts } = require("./verify-release-artifacts.cjs");

for (const [platform, resources, manifest, packages] of [
  ["macos", "mac-arm64/PiTTY.app/Contents/Resources", "latest-mac.yml", ["PiTTY-1.2.3-mac-arm64.zip", "PiTTY-1.2.3-mac-arm64.dmg"]],
  ["windows", "win-unpacked/resources", "latest.yml", ["PiTTY-1.2.3-win-x64.exe"]],
]) {
  test(`${platform} upload requires complete PiTTY packages, clients and updater metadata`, (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "pitty-artifacts-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const write = (name, data = "fixture") => {
      const file = path.join(root, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, data);
    };
    const verify = () => verifyArtifacts(platform, "1.2.3", root);
    const source = `${resources}/app-update.yml`;
    const metadata = { version: "1.2.3", path: packages[0], files: packages.map((url) => ({ url })) };
    const expected = [manifest, ...packages.flatMap((file) => [file, `${file}.blockmap`])];
    for (const file of [...expected, "builder-debug.yml", "PiTTY-1.2.3-portable-win-x64.exe"]) {
      write(file);
    }
    for (const client of ["mosh/mosh-client", "et/et"]) {
      write(`${resources}/${client}${platform === "windows" ? ".exe" : ""}`);
    }
    write(source, "provider: github\nowner: aenerv7\nrepo: PiTTY");
    write(manifest, JSON.stringify(metadata));
    assert.deepEqual(verify(), expected);

    write(`${packages[0]}.blockmap`, "");
    assert.throws(verify, /Empty artifact/);
    write(`${packages[0]}.blockmap`);
    write(manifest, JSON.stringify({ ...metadata, version: "1.2.4" }));
    assert.throws(verify, assert.AssertionError);
    write(manifest, JSON.stringify({ ...metadata, files: [...metadata.files, { url: "unpublished.zip" }] }));
    assert.throws(verify, assert.AssertionError);
    write(manifest, JSON.stringify(metadata));
    write(source, "provider: github\nowner: binaricat\nrepo: Netcatty");
    assert.throws(verify, assert.AssertionError);
  });
}
