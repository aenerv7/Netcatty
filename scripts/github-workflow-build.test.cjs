const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { parse } = require("yaml");

const buildWorkflow = fs.readFileSync(
  path.join(__dirname, "..", ".github", "workflows", "build.yml"),
  "utf8",
);
const workflow = parse(buildWorkflow);
const { prepare, build, release } = workflow.jobs;
const etLinuxScript = fs.readFileSync(path.join(__dirname, "build-et", "build-linux.sh"), "utf8");
const etMacScript = fs.readFileSync(path.join(__dirname, "build-et", "build-macos.sh"), "utf8");

test("build workflow no longer installs removed legacy agent binaries", () => {
  for (const stale of [
    "@agentclientprotocol/claude-agent-acp",
    "@agentclientprotocol/sdk",
    "@zed-industries/codex-acp",
    "codex-acp",
  ]) {
    assert.equal(
      buildWorkflow.includes(stale),
      false,
      `build workflow must not reference removed legacy package: ${stale}`,
    );
  }
});

test("only stable PiTTY tags can publish, never branch builds or PRs", () => {
  assert.deepEqual(workflow.on.push.tags, ["v[0-9]+.[0-9]+.[0-9]+"]);
  assert.equal(workflow.on.workflow_dispatch.inputs.publish_release.default, false);
  assert.match(prepare.env.PUBLISH, /github.repository == 'aenerv7\/PiTTY'/);
  assert.match(prepare.env.PUBLISH, /github.ref_type == 'tag'/);
  assert.match(prepare.env.PUBLISH, /github.event_name == 'push' && !github.event.deleted && vars.MANUAL_RELEASE_TAG != github.ref_name/);
  assert.match(prepare.env.PUBLISH, /github.event_name == 'workflow_dispatch' && inputs.publish_release/);
  assert.equal(release.if, "needs.prepare.outputs.publish == 'true'");
  assert.deepEqual(release.needs, ["prepare", "build"]);
  assert.equal(workflow.permissions.contents, "read");
  assert.equal(release.permissions.contents, "write");
});

test("release preflight checks tag format and ancestry on the matching version branch", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pitty-release-ref-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const step = prepare.steps.find(({ id }) => id === "version");
  for (const [ref, valid] of [
    ["refs/tags/v1.2.3", true], ["refs/tags/v1.2.4", false], ["refs/heads/v1.2.3", false],
    ["refs/tags/v1.2.3-rc.1", false], ["refs/tags/v01.2.3", false], ["refs/tags/v1.2.3+fix", false],
  ]) {
    const result = spawnSync("bash", ["-eo", "pipefail", "-c", `
      git() { [[ "$*" == 'merge-base --is-ancestor HEAD refs/remotes/origin/1.2.3' ]]; }
      ${step.run}`], {
      cwd: dir,
      env: { ...process.env, PUBLISH: "true", GITHUB_REF: ref, GITHUB_REF_NAME: ref.split("/").pop(), GITHUB_OUTPUT: "output" },
      encoding: "utf8",
    });
    assert.equal(result.status === 0, valid, `${ref}: ${result.stderr}`);
    if (valid) {
      assert.match(fs.readFileSync(path.join(dir, "output"), "utf8"), /version=1\.2\.3\npublish=true/);
    }
  }
});

test("manual rebuild uses only the configured version branch and never publishes", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pitty-manual-ref-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const step = prepare.steps.find(({ id }) => id === "version");
  for (const [event, branch, tag, expected] of [
    ["workflow_dispatch", "1.2.3", "v1.2.3", "1.2.3"],
    ["workflow_dispatch", "1.2.4", "v1.2.3", "0.0.0-sha-abcdef0"],
    ["workflow_dispatch", "feature", "vfeature", "0.0.0-sha-abcdef0"],
    ["push", "1.2.3", "v1.2.3", "0.0.0-sha-abcdef0"],
  ]) {
    const output = path.join(dir, `${event}-${branch}`);
    const result = spawnSync("bash", ["-e", "-c", step.run], {
      env: {
        ...process.env, PUBLISH: "false", MANUAL_RELEASE_TAG: tag, GITHUB_EVENT_NAME: event,
        GITHUB_REF: `refs/heads/${branch}`, GITHUB_REF_NAME: branch,
        GITHUB_OUTPUT: output, GITHUB_SHA: "abcdef0123",
      },
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.readFileSync(output, "utf8").trim(), `version=${expected}\npublish=false`);
  }
});

test("only native Apple Silicon and x64 NSIS packages are built with upstream clients", () => {
  assert.deepEqual(Object.keys(workflow.jobs), ["prepare", "build", "release"]);
  assert.deepEqual(build.strategy.matrix.include.map(({ os, targets, client }) => [os, targets, client]), [
    ["macos-latest", "--mac dmg zip --arm64", "--platform=darwin --arch=universal"],
    ["windows-latest", "--win nsis --x64", "--platform=win32 --arch=x64"],
  ]);
  assert.equal(workflow.env.MOSH_BIN_OWNER, "binaricat");
  assert.equal(workflow.env.MOSH_BIN_REPO, "MoshCatty");
  assert.equal(workflow.env.ET_BIN_OWNER, "binaricat");
  assert.equal(workflow.env.ET_BIN_REPO, "Netcatty-et-bin");
  for (const client of ["mosh", "et"]) {
    assert.ok(buildWorkflow.includes(`node scripts/resolve-${client}-bin-release.cjs`));
    assert.ok(buildWorkflow.includes(`npm run fetch:${client} -- \${{ matrix.client }}`));
  }
  assert.doesNotMatch(buildWorkflow, /VITE_SYNC_|ALLOW_UNVERIFIED|RELEASE_TOKEN/);
});

test("only release packaging receives signing credentials; builder never publishes", () => {
  const signing = build.steps.filter((step) => JSON.stringify(step).includes("secrets."));
  assert.equal(signing.length, 1);
  assert.equal(signing[0].if, "needs.prepare.outputs.publish == 'true'");
  for (const name of ["MAC_CSC_LINK", "MAC_CSC_KEY_PASSWORD", "APPLE_ID", "APPLE_TEAM_ID", "APPLE_APP_SPECIFIC_PASSWORD", "WIN_CSC_LINK", "WIN_CSC_KEY_PASSWORD"]) {
    assert.ok(JSON.stringify(signing[0].env).includes(`secrets.${name}`));
  }
  assert.match(signing[0].run, /forceCodeSigning=true/);
  const packages = build.steps.filter(({ run }) => run?.includes("electron-builder --config"));
  assert.equal(packages.length, 2);
  for (const step of packages) {
    assert.match(step.run, /\$\{\{ matrix.targets \}\} --publish=never/);
  }
});

test("release asset allowlist includes only installers and their updater files", () => {
  const upload = build.steps.find(({ uses }) => uses?.startsWith("actions/upload-artifact@"));
  const publish = release.steps.find(({ uses }) => uses?.startsWith("softprops/action-gh-release@"));
  assert.equal(upload.with["if-no-files-found"], "error");
  assert.equal(publish.with.fail_on_unmatched_files, true);
  const files = publish.with.files.trim().replaceAll("${{ needs.prepare.outputs.version }}", "1.2.3").split("\n");
  assert.deepEqual(files.sort(), [
    "latest-mac.yml", "latest.yml",
    ...["mac-arm64.dmg", "mac-arm64.zip", "win-x64.exe"].flatMap((suffix) => [suffix, `${suffix}.blockmap`].map((file) => `PiTTY-1.2.3-${file}`)),
  ].map((file) => `artifacts/${file}`).sort());
});

test("build workflow initializes MSVC before Windows packaging", () => {
  const msvcStep = /name:\s*Set up MSVC developer command prompt[\s\S]*?if:\s*matrix\.name == 'windows'[\s\S]*?uses:\s*ilammy\/msvc-dev-cmd@v1[\s\S]*?arch:\s*x64/;
  assert.match(
    buildWorkflow,
    msvcStep,
    "Windows package builds must initialize the MSVC developer prompt so cl.exe is available for the Windows Hello helper",
  );
});

test("et binary build scripts retry dependency configure and pin ninja", () => {
  for (const [name, script] of [
    ["linux", etLinuxScript],
    ["macos", etMacScript],
  ]) {
    assert.match(script, /retry_command\(\)/, `${name} et build must retry transient dependency failures`);
    assert.match(script, /retry_command cmake -S/, `${name} et build must retry CMake configure`);
    assert.match(script, /NINJA_BIN=\$\(command -v ninja\)/, `${name} et build must resolve ninja before configure`);
    assert.match(script, /-DCMAKE_MAKE_PROGRAM="\$NINJA_BIN"/, `${name} et build must pass the resolved ninja path`);
  }
});
