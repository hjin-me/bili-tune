# BiliTune

**把 B 站，变成你的音乐库。**

BiliTune 是一个基于 Electron 的桌面音乐播放器。它不抓取或下载音频，而是内嵌一个真实、可登录的 B 站网页：你在音乐界面搜索、筛选、点播时，应用让内嵌浏览器打开对应的 B 站视频页，控制页面里的 `<video>` 自动播放；切回音乐界面后，网页视图隐藏，声音继续播放。你还可以在“优先账号”里配置几个常听的 UP 主，让搜索先查他们的投稿，再用全站结果补齐。

![发现音乐](docs/screenshots/discover.png)

## 功能

- **搜索 B 站音乐视频**：支持综合排序、最多播放、最新发布、最多收藏，以及 10 分钟以内 / 10–30 分钟 / 30–60 分钟 / 60 分钟以上时长筛选。
- **自动播放**：点击搜索结果或“播放全部”即加载真实 B 站视频页并自动开始播放；歌曲自然结束后按播放队列切到下一首。
- **真实内嵌浏览器**：前进、后退、刷新、回到首页、登录入口；在 B 站浏览器里手动点开另一个视频，也会自动同步为当前歌曲并加入队列。
- **播放队列**：播放全部、加入队列、移出、清空、上一首/下一首，以及列表循环、单曲循环、随机播放。
- **我的音乐**：收藏、最近播放、搜索历史都保存在本机；重启应用后自动恢复，但不会擅自开始播放。
- **独立播放条**：封面/标题、播放/暂停、进度拖动、音量、静音、收藏。拖动进度后会继续播放（即使 B 站的播放器在原始 seek 后会暂停）。
- **登录会话持久保存**：在内嵌的 B 站登录页登录一次，Cookie 留在 Electron 的持久化 session 中；B 站会员清晰度等权益仍按你的 B 站账号规则生效。
- **优先账号**：在“优先账号”页粘贴 B 站空间链接或 UID 即可添加（最多 5 个），支持启用/停用、上下调整优先级和移除；可选“优先展示”或“只看优先账号”。登录 B 站后，搜索先按关键词查这些账号的投稿，优先结果置顶并带“优先账号”标记，再与全站结果去重合并。未登录或账号搜索受限时会明确提示并回退到全站结果。

搜索与正在播放：

![搜索结果](docs/screenshots/search.png)

![正在播放](docs/screenshots/nowplaying.png)

优先账号配置与搜索结果：

![优先账号](docs/screenshots/priority-accounts.png)

![优先搜索结果](docs/screenshots/priority-search.png)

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
3. 左侧“优先账号”可配置优先搜索的 UP 主：粘贴空间链接（例如 `https://space.bilibili.com/486906719/upload/video`）或直接输入 UID，按回车添加；用上下箭头调整顺序，用开关启用/停用。搜索方式选“优先展示”时优先结果在最前，选“只看优先账号”时只查这些账号。
4. 左侧“播放队列”可移除歌曲、清空队列或随机播放；“正在播放”展示封面、UP 主、简介、接下来播放和播放模式。
5. 需要登录时，点左下角账号卡片或“B 站浏览器”里的“登录 B 站”，在内嵌的 B 站官方登录页扫码/登录。播放器不会保存你的密码；登录会话由 Electron 持久化到本机配置目录。优先账号的站内搜索也需要这份登录会话。
6. 在“B 站浏览器”里看到一个想听的视频时，直接点开它：BiliTune 会把它同步为当前歌曲；在浏览器里用 B 站自带的播放/暂停按钮，也会反映到下方播放条。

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

## 优先账号怎么工作

- 全站搜索接口没有可用的 UP 主过滤参数（实测附加 `mid` 会被忽略，返回结果不变）。所以“优先账号”不是简单给全站结果加权，而是**对每个启用账号单独调用账号空间的关键词搜索**，再把结果和全站搜索合并。
- 账号内搜索走 B 站空间投稿接口，需要 WBI 签名和已登录的 B 站 Cookie。请求由内嵌 B 站页面上下文发出；Electron 主进程直接请求该接口会被拦截（`ERR_BLOCKED_BY_CLIENT`）。
- 每次搜索最多查询前 5 个已启用账号，按列表顺序逐个请求；每位最多取前 20 条匹配，成功结果缓存 5 分钟。某个账号失败时保留其它账号的结果；登录失效或被风控时显示提示并回退到全站结果。
- 排序沿用 B 站的“最新发布 / 最多播放 / 最多收藏”；选“综合排序”时，优先账号内部按最新投稿排序。时长筛选在本地过滤账号结果。“加载更多”只增加全站结果，优先账号结果保持置顶。
- **它只覆盖账号实际投稿过的内容。** 例如“索尼音乐中国”没有周杰伦《晴天》，搜索“周杰伦 晴天”时该账号返回 0 条，这属于正常结果；“只看优先账号”会显示空状态并给出“改为全站优先”的按钮。
- 修改优先账号或搜索方式后，当前已经显示的搜索结果不会自动刷新；界面会提示“用新设置重新搜索”。

## 数据与隐私

- 没有自建服务器、账号系统、统计或遥测。搜索、登录和播放请求都直接发往 B 站。
- 收藏、播放队列、最近播放、搜索历史、优先账号与搜索方式、音量/播放模式，以及 B 站的登录 Cookie 都保存在 Electron 的 `userData` 目录。macOS 默认通常是 `~/Library/Application Support/BiliTune`。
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
- `src/main/bili-api.js` 通过 Electron 的 `session.fetch` 携带 B 站 Cookie 调用全站搜索/视频/账号接口，格式化标题高亮、封面 URL，过滤广告位；它还实现 WBI 签名和账号内关键词搜索。空间搜索的请求通过 `BrowserController.pageFetch` 在内嵌 B 站页面里发出，主进程的 `session.fetch` 会被 B 站客户端拦截。
- `src/main/browser.js` 负责视频页加载与播放器控制，并向账号搜索提供页面上下文 fetch。`preload/browser-preload.js` 只做一件事：把 `<video>` 的 `ended` 事件通知主进程，供播放队列接管下一首。
- `src/shared/player-core.js` 是主进程、渲染进程和测试共用的纯逻辑：BV 号校验、时长/计数格式化、URL 解析、下一首/上一首索引。
- 渲染层负责把“优先账号结果”与“全站结果”合并：优先结果置顶、按 BV 号去重、全站结果追加在后；只有账号搜索被明确限制或失败时才显示提示并降级。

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

- `npm test`：**30 项通过**（`player-core`、`store`、`bili-api`）。
- `npm run test:live`：
  - 核心 E2E **15 项通过**：搜索、排序、时长筛选、自动播放、暂停/继续、拖动进度后继续播放、收藏、队列增删、上一首/下一首、正在播放页、浏览器视图边界、手动导航同步、登录入口、重启持久化。
  - 自动连播 E2E：选两条 31 秒/27 秒的真实短视频连续播放，首条自然结束后准确切到队列第二条，没有被 B 站推荐跳转抢走。
  - 优先账号 E2E：未提供登录配置时运行 **7 项**未登录/配置页/回退检查；提供登录配置时共 **12 项**，额外验证账号内“晴天”命中并置顶、加载更多不重复、只看优先账号、“周杰伦 晴天”无结果时切回全站，以及重启后配置恢复。
- 打包后的 `BiliTune.app` 也单独做过启动、搜索、自动播放与优先账号配置/搜索的冒烟测试。

`npm run test:live` 需要网络、图形桌面和 Electron 运行环境，整体约 2–3 分钟；它会把测试配置放进系统临时目录，结束后清理，不会动你的正常音乐库。也分别提供了 `test:live:core`、`test:live:autonext` 和 `test:live:priority`。

要运行优先账号的“已登录”检查，传入一个已登录 BiliTune 的 `userData` 目录作为副本来源：

```bash
BILITUNE_LIVE_AUTH_PROFILE="$HOME/Library/Application Support/BiliTune" npm run test:live:priority
```

测试只会复制这个目录到系统临时目录里使用，结束后删除副本；不读取、不打印 Cookie 内容，也不会修改源目录。未设置该变量时，已登录部分会显示 SKIP，未登录回退检查仍会运行。

## 重新打包

```bash
npm run package
```

输出在 `dist/BiliTune-<platform>-<arch>/BiliTune.app`，macOS 上同时会生成便于传输的 `dist/BiliTune-macOS-arm64.zip`。脚本会应用 `assets/icon.icns` 并做本地 ad-hoc 签名。它**不是公证发行版**；若要分享给其他 Mac，仍需 Apple Developer ID 签名和 notarization，并提供对应架构的构建。

## 说明

- BiliTune 与哔哩哔哩官方无关；Bilibili / 哔哩哔哩是其权利人的商标。
- 音乐、视频及封面版权归原作者和 B 站所有。请通过 B 站正常规则收听，支持正版。
- 项目采用 MIT License，详见 [LICENSE](LICENSE)。
