# PiTTY code signing

Download installers from [aenerv7/PiTTY Releases](https://github.com/aenerv7/PiTTY/releases). PiTTY does not inherit Netcatty's signing arrangements. Do not assume that an artifact is signed or notarized.

Check the downloaded build before running it:

- **macOS arm64:** verify the DMG with `hdiutil verify <file.dmg>`. Check the mounted app with `codesign --verify --deep --strict --verbose=2 /path/to/PiTTY.app` and inspect its identity with `codesign -dv --verbose=4 /path/to/PiTTY.app`. A valid local signature does not establish publisher identity or notarization.
- **Windows x64:** run `Get-AuthenticodeSignature .\installer.exe` in PowerShell with the actual NSIS installer filename. Inspect the status and signer certificate.

If the source or signer is unexpected, do not run the file. Report the release tag and filename in [PiTTY Issues](https://github.com/aenerv7/PiTTY/issues) without sharing private data.
