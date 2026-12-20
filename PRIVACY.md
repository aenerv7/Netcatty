# PiTTY privacy

PiTTY (`github.aenerv7.pitty`) uses its own application-data directory and keychain entries, separate from Netcatty. Compatibility identifiers in plugin APIs, files and cloud data do not imply shared local storage.

## On your device

PiTTY may store hosts, usernames, credentials, keys, snippets, session and workspace state, transfer history, editor data, agent conversations, settings and diagnostic logs. Sensitive fields use OS-backed protection where available. Protect your device, backups and exported files.

Removing the app does not necessarily remove its data directory, keychain entries, exports or remote copies. Manage those separately. Check the profile name before deleting any data.

## Network connections

- **App updates:** GitHub receives request metadata, including your IP address, when PiTTY checks or downloads [aenerv7/PiTTY releases](https://github.com/aenerv7/PiTTY/releases).
- **Remote sessions and files:** Destination hosts and configured proxies handle connection traffic. Sessions can exchange authentication data, terminal input and output, forwarded traffic and files.
- **Optional sync:** PiTTY encrypts the vault locally and exchanges it with your WebDAV server or S3-compatible storage. The service also receives authentication and request metadata. Connecting two clients to the same remote data can share changes across profiles.
- **AI and plugins:** Configured providers, agents and integrations may process prompts, selected context, tool inputs and outputs, and files according to their permissions and policies. See [external agent boundaries](docs/features/external-mcp-privacy.md).

## Feedback

[Issues](https://github.com/aenerv7/PiTTY/issues) and [Discussions](https://github.com/aenerv7/PiTTY/discussions) are public. Remove credentials, host details and private content from logs and screenshots before posting.
