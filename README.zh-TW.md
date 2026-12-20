# PiTTY

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja-JP.md)

PiTTY 是從 `binaricat/Netcatty` 分支出來、獨立維護的桌面 SSH 用戶端，提供分割終端機、主機管理、連接埠轉送及雙窗格檔案管理員。

![終端機與主機概覽](docs/assets/readme/overview.webp)

## 安裝與更新

下載與應用程式更新均來自 [PiTTY Releases](https://github.com/aenerv7/PiTTY/releases)。搭載 Apple 晶片的 Mac 請選擇 **macOS arm64 DMG**，Windows 請選擇 **x64 NSIS 安裝程式（.exe）**。macOS ZIP 和更新中繼資料供更新程式使用，並非其他安裝版本。參閱[簽章說明](CODE_SIGNING_POLICY.md)和[隱私權說明](PRIVACY.md)。

## 使用方式

- **本機資料**：PiTTY（`github.aenerv7.pitty`）使用獨立的資料目錄和鑰匙圈項目，不共用 Netcatty 的設定檔。
- **檔案管理**：檔案管理員的左右窗格和終端機的檔案面板均可切換通訊協定。**自動（Auto）**會先嘗試 SFTP，無法使用時改用 SCP；也可手動指定 **SFTP** 或 **SCP**。
- **同步**：僅支援 WebDAV 和相容於 S3 的儲存服務。連接現有雲端資料前，請先備份資產庫。
- **擴充功能**：[外掛 API](docs/plugin-platform/contract-and-sdk.md)、檔案格式和雲端資料保留 Netcatty 相容識別碼。

## 開發

準備 Node.js **22.24.0**、npm 和本機編譯工具。

```sh
git clone https://github.com/aenerv7/PiTTY.git
cd PiTTY
npm ci
npm run dev
```

預設分支與上游最新穩定版同名（`1.2.3`），PiTTY 發行標籤為 `v1.2.3`。上游標籤另行存放。參閱[開發與升級指南](docs/development.zh-CN.md)和[貢獻指南](CONTRIBUTING.md)。

[回報問題或提出需求](https://github.com/aenerv7/PiTTY/issues) · [提問與討論](https://github.com/aenerv7/PiTTY/discussions)

## 致謝與授權

以 binaricat 和貢獻者開發的 Netcatty 為基礎，採用 [GPL-3.0](LICENSE) 授權。圖示使用 [Fenix](https://github.com/aenerv7/fenix) 的白兔與 Netcatty 原有的深藍底色。第三方資源保留各自的授權條款。
