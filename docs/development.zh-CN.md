# Netcatty 开发指南

本文面向修改桌面客户端的开发者。命令在仓库根目录执行。依赖版本以 [锁文件](../package-lock.json) 为准，任务入口见 [package.json](../package.json)。

## 定制版维护规则

本仓库是 [Netcatty](https://github.com/binaricat/Netcatty) 的个性化定制版。每个上游 Release 对应一个 `<版本号>-fix` 分支，例如 `v1.2.3` 对应 `1.2.3-fix`。**最新版本的 `-fix` 分支是本仓库的主分支**，日常修改在该分支上维护。

合并上游新版本时，保留上一版的全部定制和修复：

1. 对比上一版 `-fix` 分支与其对应的上游 Release，列出本仓库的全部修改。
2. 基于上游新 Release 创建对应的 `-fix` 分支，逐项核对上游新版本的实际行为。已包含相同或等价修复的，不重复应用；仅部分覆盖的，补齐差异；其余修改全部迁移。
3. 逐项验证原有定制和修复仍然生效，再将新分支设为主分支。

## 从干净检出启动

使用 Node.js 22 的最新补丁版和 npm，与 [CI](../.github/workflows/test.yml) 的 Node 主版本一致。编译原生模块需要 Python 和本机编译工具链；macOS 可用 `xcode-select -p` 确认开发工具路径。

```sh
npm ci
npm run dev
```

- `npm ci` 安装根包和工作区，运行依赖补丁，并为 Electron 重建原生模块。不要跳过安装脚本。切换 Electron 版本后，如遇原生模块 ABI 不匹配，执行 `npm run rebuild`。
- `dev` 依次准备 Mosh、Eternal Terminal（ET）、preload 和插件依赖，运行 ESLint，然后启动 Vite 和 Electron。首次启动需要访问 GitHub；Vite 严格使用 5173 端口。窗口没出现时先检查前序步骤和端口占用。
- 要验证生产页面，运行 `npm run build` 后执行 `npm start`。这仍是未打包的 Electron，使用独立的开发数据目录，见 [appProfile.cjs](../electron/appProfile.cjs)。`npm run preview` 不能替代 Electron 的 IPC 验证。

## 从入口定位代码

```text
主进程  electron/main.cjs → windowManager → 主窗口
           ↑ IPC                            ↓ 加载页面
预加载  electron/preload.cjs          index.tsx → App.tsx
           ↑ window.netcatty                 ↓
渲染端  基础设施适配器 ← 应用状态与操作 ← AppShell / 组件
                              ↓
                          domain 纯逻辑
```

主窗口在开发时加载 Vite，打包后加载 `app://netcatty/index.html`。它开启上下文隔离、关闭 Node 集成。主进程在 [registerBridges.cjs](../electron/main/registerBridges.cjs) 组织桥接注册；预加载脚本只向页面公开受限 API。

| 要改什么 | 从哪里开始 | 边界 |
| --- | --- | --- |
| 窗口、页面、弹层 | [index.tsx](../index.tsx)、[App.tsx](../App.tsx)、[AppShell.tsx](../application/app/AppShell.tsx)、[hosts](../application/app/hosts/) | 按窗口路由选择视图。组件处理展示和交互，不直连存储或网络。 |
| 设置、资产库、终端状态 | [publishers](../application/app/publishers/)、[application/state](../application/state/) | Publisher 挂载状态 Hook，视图订阅所需状态。跨视图操作查 [AppHandlers.ts](../application/app/AppHandlers.ts)。 |
| 主机、工作区、分屏规则 | [domain](../domain/)，例如 [workspace.ts](../domain/workspace.ts) | 输入模型，返回结果；同目录测试覆盖边界条件。 |
| 持久化 | [storageKeys.ts](../infrastructure/config/storageKeys.ts)、[localStorageAdapter.ts](../infrastructure/persistence/localStorageAdapter.ts)、[secureFieldAdapter.ts](../infrastructure/persistence/secureFieldAdapter.ts) | 新键集中定义，旧数据可迁移。敏感字段走凭据桥；解密失败时保留原密文，不当作明文使用。 |
| 本机能力 | [electron/bridges](../electron/bridges/)、[preload/api.cjs](../electron/preload/api.cjs) | 主进程负责资源生命周期，渲染端通过适配器调用。改 preload 后执行 `npm run build:preload` 并重启 Electron；仅刷新页面不够。 |

## SSH 会话

创建标签页不等于建立连接。排查时先分清是界面状态、拨号，还是已连接后的数据传输。

1. **连接**：[终端启动器](../components/terminal/runtime/createTerminalSessionStarters.ts) 的 `startSSH` 准备连接参数，调用 [useTerminalBackend](../application/state/useTerminalBackend.ts) 的 `startSSHSession`。预加载通过 `netcatty:start` 请求 [SSH 桥](../electron/bridges/sshBridge.cjs)。启用终端 Worker 时，主进程会把请求转发到 [Worker 运行时](../electron/terminalWorker/runtime.cjs)，应在实际执行连接的进程追踪 `startSSHSessionWrapper`。
2. **输入与输出**：输入经 `writeToSession` 和 `netcatty:write` 到 [terminalBridge.cjs](../electron/bridges/terminalBridge.cjs)。输出走 `onSessionData` 订阅，交给 `writeSessionData`。若连接成功但无回显，按同一后端会话 ID 检查写入与订阅两端。
3. **关闭**：[useSessionState](../application/state/useSessionState.ts) 管理标签与工作区状态，后端 `closeSession` 通过 `netcatty:close:await` 交给终端桥。测试时分别断言标签已移除和后端已释放连接。

## 按改动选择验证

```sh
# 先按文件路径片段筛选，再跑全套单元测试
npm test -- --filter domain/workspace.test.ts
npm run lint
npm test
npm run build
```

[测试入口](../scripts/run-tests.mjs) 默认排除 `*.live.test.*` 和 `*.docker.test.*`。`npm test` 还会先构建插件依赖并检查 CodeBuddy SDK 类型契约。修复缺陷时先写复现测试，确认失败后再修复并复跑。

- **AI 工具**：修改 [能力目录](../electron/capabilities/catalog/) 后运行 `npm run generate:capability-tools`，检查并提交生成差异。回合由 [AgentRuntime](../infrastructure/ai/harness/agentRuntime.ts) 管理；停止统一走 `stopAgentTurn()`。
- **插件**：从 [协议源](../packages/plugin-contract/schema/) 修改契约，运行 `npm run generate:plugin-contract` 和 `npm run check:plugin-contract`。宿主改动跑 `npm run test:plugin-runtime` 与 `npm run test:plugin-runtime:electron`。参见 [宿主渲染 UI](plugin-platform/host-rendered-ui.md)。
- **打包资源**：执行 `npm run pack:dir`，检查应用目录。Vite 产物在 `dist/`；主进程运行时额外引用的共享文件需要被 [打包配置](../electron-builder.config.cjs) 的 `files` 收录。必须以真实文件路径启动的程序还要检查 `asarUnpack` 或 `extraResources`。

## macOS 本地打包

`npm run build` 会复制 Monaco、生成 `electron/preload.bundle.cjs`、构建插件工作区和 Vite 页面，不生成安装包。`npm run pack:mac` 会先执行该构建，再由 electron-builder 分别输出 arm64 和 x64 的 DMG、ZIP 到 `release/`，不发布到 GitHub。

如需内置 Mosh 和 ET，先执行以下命令。打包器只收录磁盘上已存在的客户端；这里的 `universal` 指两个客户端，不代表 Netcatty 本身是通用应用。

```sh
npm run fetch:mosh:dev
npm run fetch:et:dev
test -x resources/mosh/darwin-universal/mosh-client && test -x resources/et/darwin-universal/et
```

需要复现特定构建时，记录 Git 提交和下载日志中的 `MOSH_BIN_RELEASE`、`ET_BIN_RELEASE`，下次将两个标签作为同名环境变量传入。源码默认版本为 `0.0.0`；正式发布的版本映射见 [构建工作流](../.github/workflows/build.yml)。

### 本地签名与验证

使用钥匙串中有私钥的代码签名身份。仅在本次命令中指定身份，避免自动选中其他证书。以下步骤仅用于本地签名，不提交 Apple 公证。

**受信任身份**：在第一条命令的输出中确认指纹，再运行打包命令。

```sh
security find-identity -v -p codesigning
CSC_NAME='替换为目标证书的 SHA-1 指纹' npm run pack:mac -- -c.mac.notarize=false -c.forceCodeSigning=true
```

**本机自签名身份**：若 `security find-identity -p codesigning` 能找到目标，但加 `-v` 后找不到，electron-builder 不会自动选中它。先核对证书来源、用途和有效期。对已确认的本地测试证书，可以用下列钩子显式指定指纹，无需更改系统信任设置。将其保存为 `release/sign-local.cjs`（`release/` 不入库）。

```js
const { signAsync } = require('@electron/osx-sign');
const { execFileSync } = require('node:child_process');

module.exports = async function signLocal(options) {
  const identity = process.env.LOCAL_SIGN_SHA1;
  if (!/^[0-9A-F]{40}$/.test(identity ?? '')) {
    throw new Error('Expected LOCAL_SIGN_SHA1');
  }

  await signAsync({ ...options, identity, identityValidation: false });
  execFileSync('/usr/bin/codesign', [
    '--verify', '--strict', `-R=certificate leaf = H"${identity}"`, options.app,
  ], { stdio: 'inherit' });
};
```

```sh
export LOCAL_SIGN_SHA1='替换为目标证书的 40 位大写十六进制指纹'
npm run pack:mac -- -c.mac.identity=- -c.mac.sign=./release/sign-local.cjs \
  -c.mac.timestamp=none -c.mac.notarize=false -c.forceCodeSigning=true \
  -c.dmg.writeUpdateInfo=false -c.extraMetadata.version="0.0.0-sha-$(git rev-parse --short=7 HEAD)"
```

这里 `-` 仅用于进入自定义签名钩子，不能省略 `mac.sign`，否则会变成临时签名。钩子在生成 DMG 和 ZIP 前验证应用签名。若还要签 DMG 本身，对本次生成的每个镜像执行 `codesign --timestamp=none --sign "$LOCAL_SIGN_SHA1" 路径.dmg`。签名会改变镜像内容，因此上面关闭了 DMG 更新元数据生成。

双架构打包会依次重建原生模块。若最后构建的架构与开发机不同，在下次启动开发环境前运行 `npm run rebuild`，避免 `node-pty` 加载错误架构。

### 检查产物

```sh
# 对照 Authority 或证书指纹，确认使用了预期身份
for app in release/mac*/Netcatty.app; do
  codesign --verify --deep --strict --verbose=2 "$app" || exit 1
  codesign -dv --verbose=4 "$app" 2>&1 | grep -E '^(Identifier|Authority|TeamIdentifier)='
done
for image in release/*.dmg; do hdiutil verify "$image" || exit 1; done
for archive in release/*.zip; do unzip -tq "$archive" || exit 1; done
```

`codesign` 检查应用签名，`hdiutil` 与 `unzip` 检查容器完整性。三者都不能证明已通过 Apple 公证。对外分发需另行使用 Developer ID 和公证流程；不要将证书、私钥或公证凭据写入仓库。
