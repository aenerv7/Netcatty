# PiTTY

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja-JP.md)

PiTTY is a desktop SSH client with split terminals, a host vault, port forwarding and a two-pane file manager. It is an independent fork of `binaricat/Netcatty`.

![Terminal and host overview](docs/assets/readme/overview.webp)

## Install and update

Use [PiTTY Releases](https://github.com/aenerv7/PiTTY/releases) for downloads and app updates. Choose the **macOS arm64 DMG** (Apple silicon) or **Windows x64 NSIS installer (.exe)**. The macOS ZIP and update metadata are for the updater, not additional installation targets. See [signing](CODE_SIGNING_POLICY.md) and [privacy](PRIVACY.md).

## Use PiTTY

- **Local data:** PiTTY (`github.aenerv7.pitty`) uses its own data directory and keychain entries. It does not reuse your Netcatty profile.
- **Files:** In either file-manager pane or the terminal file panel, choose **Auto** to try SFTP first and fall back to SCP, or select **SFTP** or **SCP** manually.
- **Sync:** Configure your own WebDAV server or S3-compatible storage. These are the only sync options. Back up your vault before connecting to existing cloud data.
- **Extensions:** [Plugin APIs](docs/plugin-platform/contract-and-sdk.md), file formats and cloud data retain Netcatty compatibility identifiers.

## Develop

Use Node.js **22.24.0**, npm and native build tools.

```sh
git clone https://github.com/aenerv7/PiTTY.git
cd PiTTY
npm ci
npm run dev
```

The default branch follows the latest stable upstream version (`1.2.3`); `v1.2.3` is the PiTTY release tag. Upstream tags are kept separate. See [Contributing](CONTRIBUTING.md) and the [upgrade checklist (Chinese)](docs/development.zh-CN.md#定制版维护规则).

[Report a bug or request a feature](https://github.com/aenerv7/PiTTY/issues) · [Ask a question](https://github.com/aenerv7/PiTTY/discussions)

## Credits and license

Based on Netcatty by binaricat and contributors, under [GPL-3.0](LICENSE). PiTTY uses the [Fenix](https://github.com/aenerv7/fenix) rabbit on Netcatty’s original navy background. Third-party assets retain their respective licenses.
