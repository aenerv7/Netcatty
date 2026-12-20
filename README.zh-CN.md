# PiTTY

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja-JP.md)

PiTTY 是基于 `binaricat/Netcatty` 独立维护的桌面 SSH 客户端，提供分屏终端、主机管理、端口转发和双栏文件管理器。

![终端与主机概览](docs/assets/readme/overview.webp)

## 安装与更新

下载和应用更新均来自 [PiTTY Releases](https://github.com/aenerv7/PiTTY/releases)。Apple 芯片 Mac 请选择 **macOS arm64 DMG**，Windows 请选择 **x64 NSIS 安装程序（.exe）**。macOS ZIP 和更新元数据供更新器使用，不是其他安装版本。参见[签名说明](CODE_SIGNING_POLICY.md)和[隐私说明](PRIVACY.md)。

## 使用

- **本地数据**：PiTTY（`github.aenerv7.pitty`）使用独立的数据目录和钥匙串条目，不复用 Netcatty 配置。
- **文件管理**：文件管理器左右两栏和终端文件面板均可切换协议。**自动（Auto）**优先尝试 SFTP，不可用时回退到 SCP；也可手动指定 **SFTP** 或 **SCP**。
- **同步**：仅支持 WebDAV 和兼容 S3 的存储。连接已有云端数据前，请先备份资产库。
- **扩展**：[插件 API](docs/plugin-platform/contract-and-sdk.md)、文件格式及云端数据保留 Netcatty 兼容标识。

## 开发

准备 Node.js **22.24.0**、npm 和本机编译工具链。

```sh
git clone https://github.com/aenerv7/PiTTY.git
cd PiTTY
npm ci
npm run dev
```

默认分支与上游最新稳定版同名（`1.2.3`），PiTTY 发布标签为 `v1.2.3`。上游标签单独存放。参见[开发与升级指南](docs/development.zh-CN.md)和[贡献指南](CONTRIBUTING.md)。

[报告问题或提出需求](https://github.com/aenerv7/PiTTY/issues) · [提问与讨论](https://github.com/aenerv7/PiTTY/discussions)

## 致谢与许可

基于 binaricat 和贡献者开发的 Netcatty，遵循 [GPL-3.0](LICENSE)。图标使用 [Fenix](https://github.com/aenerv7/fenix) 的白兔和 Netcatty 原有的深蓝底色。第三方资源保留各自的许可。
