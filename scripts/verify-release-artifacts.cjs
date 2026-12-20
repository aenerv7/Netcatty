const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parse } = require("yaml");

function verifyArtifacts(platform, version, root = "release") {
  assert.ok(["macos", "windows"].includes(platform), `Unknown platform: ${platform}`);
  assert.ok(version, "Missing package version");
  const mac = platform === "macos";
  const resources = mac ? "mac-arm64/PiTTY.app/Contents/Resources" : "win-unpacked/resources";
  const manifest = mac ? "latest-mac.yml" : "latest.yml";
  const base = `PiTTY-${version}-${mac ? "mac-arm64" : "win-x64"}`;
  const packages = mac ? [`${base}.zip`, `${base}.dmg`] : [`${base}.exe`];

  // Check the installed updater source and bundled clients, not just build inputs.
  const readYaml = (file) => parse(fs.readFileSync(path.join(root, file), "utf8"));
  const { provider, owner, repo } = readYaml(`${resources}/app-update.yml`);
  assert.deepEqual([provider, owner, repo], ["github", "aenerv7", "PiTTY"]);
  for (const client of ["mosh/mosh-client", "et/et"]) {
    const binary = path.join(root, resources, mac ? client : `${client}.exe`);
    assert.ok(fs.statSync(binary).size, `Empty client: ${binary}`);
  }

  // A stale architecture in latest*.yml would send users to an unpublished asset.
  const metadata = readYaml(manifest);
  assert.equal(metadata.version, version);
  assert.equal(metadata.path, packages[0]);
  assert.deepEqual(metadata.files.map(({ url }) => url), packages);
  const files = [manifest, ...packages.flatMap((file) => [file, `${file}.blockmap`])];
  for (const file of files) {
    assert.ok(fs.statSync(path.join(root, file)).size, `Empty artifact: ${file}`);
  }
  return files;
}

if (require.main === module) {
  const files = verifyArtifacts(process.argv[2], process.env.VERSION);
  const paths = files.map((file) => `release/${file}`);
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `files<<EOF\n${paths.join("\n")}\nEOF\n`);
}

module.exports = { verifyArtifacts };
