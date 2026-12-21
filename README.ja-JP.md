# PiTTY

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja-JP.md)

PiTTY は `binaricat/Netcatty` から派生し、独立して保守されているデスクトップ SSH クライアントです。ターミナルの分割、ホスト管理、ポート転送、2 ペインのファイル管理に対応します。

![ターミナルとホストの概要](docs/assets/readme/overview.webp)

## インストールと更新

ダウンロードとアプリの更新には [PiTTY Releases](https://github.com/aenerv7/PiTTY/releases) を使用します。Apple シリコン搭載 Mac では **macOS arm64 DMG**、Windows では **x64 NSIS インストーラー（.exe）** を選んでください。macOS ZIP と更新用メタデータはアップデーター用です。[署名](CODE_SIGNING_POLICY.md)と[プライバシー](PRIVACY.md)もご確認ください。

## 使い方

- **ローカルデータ**：PiTTY（`github.aenerv7.pitty`）は専用のデータディレクトリとキーチェーン項目を使用し、Netcatty のプロファイルを共有しません。
- **ファイル管理**：ファイルマネージャーの左右のペインとターミナルのファイルパネルで転送方式を切り替えられます。**自動（Auto）** ではまず SFTP を試し、利用できなければ SCP に切り替えます。**SFTP** または **SCP** を手動で指定することもできます。
- **同期**：WebDAV と S3 互換ストレージのみ利用できます。既存のクラウドデータに接続する前に保管庫をバックアップしてください。
- **拡張機能**：[プラグイン API](docs/plugin-platform/contract-and-sdk.md)、ファイル形式、クラウドデータには Netcatty との互換性を保つ識別子が残っています。

## 開発

Node.js **22.24.0**、npm、ネイティブビルドツールを用意してください。

```sh
git clone https://github.com/aenerv7/PiTTY.git
cd PiTTY
npm ci
npm run dev
```

既定のブランチ名は上流の最新安定版と同じ `1.2.4` で、PiTTY のリリースタグは `v1.2.4` です。上流のタグは別に管理します。[開発・更新手順（中国語）](docs/development.zh-CN.md)と[貢献ガイド](CONTRIBUTING.md)をご覧ください。

[不具合報告・機能要望](https://github.com/aenerv7/PiTTY/issues) · [質問・議論](https://github.com/aenerv7/PiTTY/discussions)

## 謝辞とライセンス

binaricat とコントリビューターによる Netcatty を基に、[GPL-3.0](LICENSE) で配布されます。アイコンは [Fenix](https://github.com/aenerv7/fenix) の白いウサギとグラファイトグレーのグラデーション背景を組み合わせています。第三者の素材にはそれぞれのライセンスが適用されます。
