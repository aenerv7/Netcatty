# Contributing to PiTTY

PiTTY is an independent fork of `binaricat/Netcatty`. Follow the [Code of Conduct](CODE_OF_CONDUCT.md). Contributions are licensed under [GPL-3.0](LICENSE).

## Feedback

- [Report a bug or request a feature](https://github.com/aenerv7/PiTTY/issues/new/choose). Use the [issue templates](.github/ISSUE_TEMPLATE/) even with `gh` or the API. Start the title with `[Bug]`, `[Feature]` or `[Other]` and a summary of at least four characters. Example: `[Bug] SFTP upload fails on Windows`.
- Include the PiTTY version, OS, architecture and reproduction steps. Remove credentials and identifying data from logs and screenshots.
- Ask questions in [PiTTY Discussions](https://github.com/aenerv7/PiTTY/discussions).

## Development

Use Node.js **22.24.0**, npm, Python and native build tools.

```sh
git clone https://github.com/aenerv7/PiTTY.git
cd PiTTY
npm ci
npm run dev
```

Start from the default branch, currently `1.2.3`. It tracks the latest stable upstream release by version number. PiTTY release tags such as `v1.2.3` are separate from upstream tags. See the [upgrade checklist](docs/development.zh-CN.md#定制版维护规则).

## Pull requests

1. Create a topic branch. For a bug, reproduce it with a failing test first.
2. Keep pure logic in `domain/`, application state in `application/state/` and presentation in `components/`. Route storage and network access through adapters. Preserve plugin contracts and file and sync compatibility keys.
3. If the capability catalog changes, run `npm run generate:capability-tools` and include the generated changes.
4. Run `npm run lint`, `npm test` and `npm run build`. Document any checks you could not run.
5. Open a pull request against the default version branch using the [PR template](.github/PULL_REQUEST_TEMPLATE.md).

Release targets are macOS arm64 DMG and Windows x64 NSIS EXE only. The macOS ZIP and required update metadata accompany the installers. See [packaging](docs/development.zh-CN.md#打包与发布范围).
