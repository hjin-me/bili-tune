# BiliTune

**把 B 站，变成你的音乐库。**

BiliTune 是一个基于 Electron 的桌面音乐播放器。它不抓取或下载音频，而是内嵌一个真实、可登录的 B 站网页：你在音乐界面搜索、筛选、点播时，应用让内嵌浏览器打开对应的 B 站视频页，控制页面里的 `<video>` 自动播放；切回音乐界面后，网页视图隐藏，声音继续播放。

![发现音乐](docs/screenshots/discover.png)

## 功能

- **搜索 B 站音乐视频**：支持综合排序、最多播放、最新发布、最多收藏，以及 10 分钟以内 / 10–30 分钟 / 30–60 分钟 / 60 分钟以上时长筛选。
- **自动播放**：点击搜索结果或“播放全部”即加载真实 B 站视频页并自动开始播放；歌曲自然结束后按播放队列切到下一首。
- **真实内嵌浏览器**：前进、后退、刷新、回到首页、登录入口；在 B 站浏览器里手动点开另一个视频，也会自动同步为当前歌曲并加入队列。
- **播放队列**：播放全部、加入队列、移出、清空、上一首/下一首，以及列表循环、单曲循环、随机播放。
- **我的音乐**：收藏、最近播放、搜索历史都保存在本机；重启应用后自动恢复，但不会擅自开始播放。
- **独立播放条**：封面/标题、播放/暂停、进度拖动、音量、静音、收藏。拖动进度后会继续播放（即使 B 站的播放器在原始 seek 后会暂停）。
- **登录会话持久保存**：在内嵌的 B 站登录页登录一次，Cookie 留在 Electron 的持久化 session 中；B 站会员清晰度等权益仍按你的 B 站账号规则生效。

搜索与正在播放：

![搜索结果](docs/screenshots/search.png)

![正在播放](docs/screenshots/nowplaying.png)

## 快速开始

> 仓库不提交 `node_modules`、缓存和 `dist` 构建产物。从 GitHub clone 后，请按下面的“从源码运行”启动；需要独立 `.app` 时再执行 `npm run package`。

### 从源码运行

要求 Node.js **22.12+**（见 `package.json` 的 `engines`）和 npm。

```bash
npm install
npm start
```

首次启动可能需要下载 Electron 运行时（约 110 MB）。`npm start` 会通过 `scripts/start.js` 启动 Electron，并自动处理两个常见环境问题：

- 清掉某些终端继承的 `ELECTRON_RUN_AS_NODE`（否则 Electron 会以 Node 模式运行，不弹窗口）。
- 在普通桌面环境中保留 Chromium 沙箱。只有受限的 CI/容器终端里 Chromium 沙箱不可用时，才使用 `npm run start:no-sandbox`（等价于设置 `BILITUNE_NO_SANDBOX=1`）；不建议在普通桌面环境使用该开关。

### 直接打开打包好的 macOS 应用（Apple Silicon）

执行过 `npm run package`，或者手头的本机项目目录里已经生成了 `dist/` 时，可以直接运行：

```bash
open "dist/BiliTune-darwin-arm64/BiliTune.app"
```

也可以在 Finder 里双击 `dist/BiliTune-darwin-arm64/BiliTune.app`。

- 该 `.app` 已做本地 ad-hoc 签名，**没有经过 Apple 公证**。从本机生成的文件通常可以直接打开；如果系统拦截，可右键应用 → 打开。
- 它使用构建时的机器架构（当前交付目录是 arm64）。Intel Mac 或其他平台请从源码运行，或在目标平台重新执行 `npm run package`。
- 打包版运行时不需要 `npm install`，也不是必须联网才能启动；搜索与播放当然需要网络。

## 怎么用

1. 在顶部搜索框输入歌曲、歌手或视频关键词，按回车。
2. 用结果上方两个下拉框调整排序和时长；点歌曲即播放，点行尾的 ⊕ 可只加入队列。点“播放全部”会替换当前队列。
3. 左侧“播放队列”可移除歌曲、清空队列或随机播放；“正在播放”展示封面、UP 主、简介、接下来播放和播放模式。
4. 需要登录时，点左下角账号卡片或“B 站浏览器”里的“登录 B 站”，在内嵌的 B 站官方登录页扫码/登录。播放器不会保存你的密码；登录会话由 Electron 持久化到本机配置目录。
5. 在“B 站浏览器”里看到一个想听的视频时，直接点开它：BiliTune 会把它同步为当前歌曲；在浏览器里用 B 站自带的播放/暂停按钮，也会反映到下方播放条。

### 键盘快捷键（音乐界面）

| 快捷键 | 作用 |
| --- | --- |
| `⌘ K` / `Ctrl K` | 聚焦搜索框 |
| `Space` | 播放 / 暂停（焦点不在按钮或输入框时） |
| `←` / `→` | 后退 / 前进 5 秒 |
| `M` | 静音 / 取消静音 |
| `⌘ N` / `Ctrl N` | 下一首 |
| `Esc` | 在搜索框中退出输入焦点 |

内嵌 B 站浏览器获得焦点时，键盘输入交给 B 站网页本身处理。

## 登录、自动播放与边界

- **真实网页播放**：BiliTune 在 `WebContentsView` 里加载 `https://www.bilibili.com/video/<BV号>`，操作视频页面的 `<video>`。播放画质、音质、会员/付费内容、地区限制都以 B 站页面和你账号的实际权限为准；本项目没有音轨提取、去 DRM、绕过付费墙或离线下载。
- **可关闭的登录提示**：未登录时 B 站有时会弹出可关闭的登录提示并暂停视频。播放器会像用户点击关闭按钮一样关掉该提示，再继续标准清晰度播放；这不是绕过登录门槛。
- **硬性登录限制**：如果视频必须登录、付费或受地区限制才能观看，播放会停下并保留 B 站页面提示。请在“B 站浏览器”完成登录或查看原因，再回到播放条重试。B 站也可能随时调整前端结构；遇到无法播放时请先到内嵌浏览器里看页面提示。
- **队列优先**：B 站视频结束后会自动跳到推荐视频。BiliTune 的 preload 会提前通知主进程“视频已结束”，让播放队列负责下一首，并忽略这段短暂的推荐跳转。实测 20 秒和 31 秒的短视频自然播完后，都准确切到了队列下一首。
- **搜索限制**：搜索走 B 站公开的 Web 搜索接口。若 B 站临时限流（HTTP 412），应用会短暂重试一次，然后显示可重试的错误；也可以切到内嵌浏览器里搜索。
- **网络与页面结构**：`src/main/browser.js` 依赖 B 站的 `.bpx-player-video-wrap video` 和 `.bili-mini-mask` 等页面结构。B 站改版后可能需要更新这些选择器。

## 数据与隐私

- 没有自建服务器、账号系统、统计或遥测。搜索、登录和播放请求都直接发往 B 站。
- 收藏、播放队列、最近播放、搜索历史、音量/播放模式，以及 B 站的登录 Cookie 都保存在 Electron 的 `userData` 目录。macOS 默认通常是 `~/Library/Application Support/BiliTune`。
- 可以用环境变量 `BILITUNE_USER_DATA=/some/path` 指定独立的配置目录（自动化测试就是这么做隔离的）。
- 清空某个配置目录即可重置本地数据；不需要卸载应用。

## 工作方式

```text
renderer (沙箱化)                  main process                         Bilibili
┌─────────────────┐  IPC 白名单   ┌─────────────────────┐  loadURL     ┌──────────────┐
│ 音乐 UI / 队列   │ ───────────▶ │ BiliApi 搜索         │ ───────────▶ │ 搜索接口      │
│ 发现/收藏/设置   │              │ BrowserController    │              │ 视频页        │
│ 播放条           │ ◀─────────── │  WebContentsView    │ ◀── video ── │ <video>      │
└─────────────────┘  state 事件  │  preload: ended IPC  │  轮询状态     └──────────────┘
                                   └─────────────────────┘
```

- `BrowserWindow` 的渲染进程只加载本地 `src/renderer/index.html`，启用 `contextIsolation`、关闭 `nodeIntegration`，只通过 `src/preload/main-preload.js` 暴露白名单 IPC。
- `WebContentsView` 使用持久化 partition `persist:bilibili`；音乐模式下它只是隐藏（`setVisible(false)`），不销毁、不暂停，因此音乐继续播放。显示时，它的原生边界由渲染进程测量 `#browserViewport` 的矩形来设置；实测与 DOM 矩形逐像素一致。
- `src/main/bili-api.js` 通过 Electron 的 `session.fetch` 携带 B 站 Cookie 调用搜索/视频/账号接口，格式化标题高亮、封面 URL，过滤广告位。
- `src/main/browser.js` 负责视频页加载与播放器控制。`preload/browser-preload.js` 只做一件事：把 `<video>` 的 `ended` 事件通知主进程，供播放队列接管下一首。
- `src/shared/player-core.js` 是主进程、渲染进程和测试共用的纯逻辑：BV 号校验、时长/计数格式化、URL 解析、下一首/上一首索引。

### 目录

```text
bili-tune/
├── src/
│   ├── main/
│   │   ├── main.js          # 窗口、菜单、IPC、生命周期
│   │   ├── browser.js       # WebContentsView、自动播放、状态轮询、浏览器控制
│   │   ├── bili-api.js      # B 站搜索、视频详情、账号状态
│   │   └── store.js         # 本地 JSON 持久化与数据清洗
│   ├── preload/
│   │   ├── main-preload.js  # 给渲染进程的白名单 API
│   │   └── browser-preload.js
│   ├── renderer/
│   │   ├── index.html
│   │   ├── styles.css
│   │   └── app.js
│   └── shared/player-core.js
├── scripts/
│   ├── start.js             # 跨平台开发启动器
│   ├── package.js           # 打包与 ad-hoc 签名
│   └── make-icon.py         # 生成 PNG/ICNS 图标
├── assets/                  # icon.png / icon.icns
├── tests/                   # 单元测试 + 真实联网 E2E
├── docs/screenshots/
└── dist/                    # 本地构建产物（.gitignore 忽略，不提交）
```

## 测试

```bash
npm test          # 纯逻辑单元测试，不联网、不需要图形界面
npm run test:live # 真实 B 站联网 E2E，静音运行，使用临时配置目录
```

当前版本的实际验证结果：

- `npm test`：**17 项通过**（`player-core`、`store`、`bili-api`）。
- `npm run test:live`：
  - 核心 E2E **15 项通过**：搜索、排序、时长筛选、自动播放、暂停/继续、拖动进度后继续播放、收藏、队列增删、上一首/下一首、正在播放页、浏览器视图边界、手动导航同步、登录入口、重启持久化。
  - 自动连播 E2E：选两条 31 秒/27 秒的真实短视频连续播放，首条自然结束后准确切到队列第二条，没有被 B 站推荐跳转抢走。
- 打包后的 `BiliTune.app` 也单独做过启动、搜索和自动播放的冒烟测试。

`npm run test:live` 需要网络、图形桌面和 Electron 运行环境，整体约 1–2 分钟；它会把测试配置放进系统临时目录，结束后清理，不会动你的正常音乐库。也分别提供了 `test:live:core` 和 `test:live:autonext`。

## 重新打包

```bash
npm run package
```

输出在 `dist/BiliTune-<platform>-<arch>/BiliTune.app`，macOS 上同时会生成便于传输的 `dist/BiliTune-macOS-arm64.zip`。脚本会应用 `assets/icon.icns` 并做本地 ad-hoc 签名。它**不是公证发行版**；若要分享给其他 Mac，仍需 Apple Developer ID 签名和 notarization，并提供对应架构的构建。

## 说明

- BiliTune 与哔哩哔哩官方无关；Bilibili / 哔哩哔哩是其权利人的商标。
- 音乐、视频及封面版权归原作者和 B 站所有。请通过 B 站正常规则收听，支持正版。
- 项目采用 MIT License，详见 [LICENSE](LICENSE)。
