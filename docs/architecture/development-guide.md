# BiliTune 新需求开发规范

更新：2026-12-27

配套阅读：[BiliTune 的 DDD 学习与架构说明](ddd.md)。那份文档解释为什么这样边界、这样分层；这份文档规定新需求来了之后具体怎么判断归属、怎么改、怎么验收。

## 1. 开始前先回答四个问题

1. 用户看到的可验收行为是什么？是否改变领域术语或限额？
2. 它属于哪个子域：优先发现、音乐库、Bilibili 连接，还是纯界面/本机外壳？
3. 哪个不变量需要被守住？例如“同时最多启用 5 个优先账号”“新播放从 0 开始”“视频结束只由本地队列选下一首”。
4. 这项能力是否依赖网络、Electron、文件系统或 DOM？

如果四个问题答不出来，先补验收描述和术语，不要直接改事件处理器。若新术语或边界改变了 [ddd.md](ddd.md) 的上下文表，先把那份文档一起更新。

## 2. 当前代码地图

```text
src/
  domain/                      # 纯规则；不依赖 Electron、DOM、fs、网络
    shared/                    # 标识符、文本、Track 值对象规则
    priority/                  # 优先账号、启用/配置上限、使用统计
    discovery/                 # 搜索排序权重、搜索策略常量
    library/                   # 收藏夹、分卷命名、歌单文档
    playback/                  # 下一首/上一首、循环模式规则
    index.js                   # 对外公开入口
  application/
    priority-accounts.js       # 优先账号用例与结果码
  infrastructure/
    bilibili/api.js            # B 站 HTTP API 适配器
    bilibili/browser.js        # WebContentsView、视频控制与导航边界
    persistence/library-store.js
    electron/main.js
    electron/preload/*.cjs
  presentation/renderer/
    app.js                     # 状态初始化、全局事件、feature 组合
    features/                  # library-views / accounts / search / favorites / playback
    index.html
    styles.css
```

依赖方向：

```text
presentation ──▶ application ──▶ domain
      │                │
      └────────────────┴──▶ domain
infrastructure ──▶ domain（把外部数据翻译成领域数据）
```

- `domain` 只 import `domain`。不要为了一个需求把 Electron、DOM、`fs` 或 `fetch` 带进去。
- `application` 可以 import `domain`；它编排用例、接收状态快照/端口调用，并返回新状态和稳定的结果码。不要放 DOM 操作和中文提示。
- `infrastructure` 放外部世界的细节：B 站 API、网页控制、文件、Electron。不要在这里重新定义业务限额。
- `presentation` 只负责界面状态、DOM、事件和措辞。可以 import `domain` / `application`，但不能复制它们的规则。
- 跨层入口通常用 `src/domain/index.js`；不要从应用层或界面层深挖 `domain/` 内部文件。domain 内部模块之间可以用相对路径。
- 项目是原生 ESM：`.js` 的相对导入必须带扩展名；`package.json` 的 `"type": "module"` 不要移除。sandboxed preload 继续使用 `.cjs`。

### `presentationScope` 是什么

[app.js](../../src/presentation/renderer/app.js) 里的五个 feature 工厂接收一个 `presentationScope`；它传递 `state`、`ui`、`els`、DOM 辅助函数和跨 feature 的运行时回调。它只是组合根处理循环依赖的方式：

- 跨 feature 的回调可以延迟绑定；
- **业务规则不能放进 scope**，也尽量不要把新的业务判断直接写进 feature 的事件处理器。

## 3. 新需求应该放哪一层

| 需求形态 | 先改这里 | 说明 |
|---|---|---|
| 新的限制、排序规则、命名规则、纯计算 | `domain/` 对应子域 | 例如优先账号同时最多启用 5 个；先把规则和单元测试放好 |
| 多个领域操作 + 外部调用组成的流程 | `application/` | 返回 `{ ok, code, ... }` 这类稳定结果；状态更新使用新对象，不原地改输入 |
| B 站接口、WBI、网页视频、文件读写 | `infrastructure/` | 做格式翻译与失败处理；不要让原始 B 站 JSON 变成应用层模型 |
| 按钮、输入框、布局、提示、快捷键 | `presentation/renderer/features/` | 只调用用例并显示结果；不要把限制数字复制一份 |
| 本地 JSON 新字段 | 先改领域 normalizer，再改 `library-store.js` | 保持旧数据可读；给清洗/兼容写测试 |
| Electron 窗口、IPC、权限、生命周期 | `infrastructure/electron/` | IPC 只做可信输入与调用转发，不做业务判断 |

判断技巧：去掉 Electron、去掉界面、换一种持久化方式，这个规则还成立吗？成立就属于 domain 或 application；不成立就是基础设施或表现层。

## 4. 推荐开发顺序

### 4.1 先用业务语言写验收

把“点哪里 → 发生什么 → 什么绝不能发生”写成测试可以断言的行为。比如：

- 新播放必须从 0 开始；用户主动 seek 后的位置必须保留。
- 视频结束必须由本地队列决定下一首；不能被 B 站推荐页抢走。
- 满 5 个启用账号时，启用第 6 个必须被阻止并提示；停用一个后可以启用。

如果这是设计决策而不只是改文案，在同一提交里更新 [ddd.md](ddd.md) 的术语/边界说明。

### 4.2 领域层先行

- 在正确的 context 目录增加纯函数/值对象规则；常量从 domain 导出，禁止在 UI 里再写一个 `5` 或 `50`。
- 领域函数应可独立推理和测试；时间、随机数等可变因素从参数注入（参考 `nextIndex({ random })`）。
- 先写 `node:test` 单元测试。domain 测试不启动 Electron、不联网。
- 最近的基准例子是两个上限：`src/domain/priority/priority-account.js` 定义 `PRIORITY_ACCOUNT_LIMIT` / `PRIORITY_ACCOUNT_CONFIG_LIMIT`，normalize 负责把旧数据限制为 5 个启用；renderer 只从 domain 读取常量。

### 4.3 应用层编排

- 当一个需求需要“读状态 → 判断领域规则 → 返回下一个状态/结果码”时，放 `application/`。
- 不要原地修改输入数组/对象；返回新数组和新结果，renderer 再写回自己的 state。参考 `addPriorityAccount`、`setPriorityAccountEnabled`、`togglePriorityAccount`。
- 结果码是稳定的接口：如 `enabled-account-limit`、`configured-account-limit`。中文提示由 presentation 映射，不放进 domain/application。
- 如果多个聚合需要配合或需要请求外部，先把依赖作为参数/端口传入；暂不引入框架化的 DI 容器。

### 4.4 基础设施适配

- 网络请求、WBI 签名、网页 `<video>` 控制、Electron IPC 都属于这里。
- 对不可靠的站点行为使用边界保护，而不是把 B 站判断散进 renderer。两个现有案例：
  - `BrowserController` 的 fresh-start 保护：新播放时清零并处理 B 站稍后恢复的旧进度；用户主动 seek 后让位。
  - `browser-preload.cjs` 捕获 `ended` 后拦截页面自己的推荐连播处理；`will-navigate` 在队列接续期间拒绝推荐视频导航。
- 新增 B 站字段先在 infrastructure 翻译成 `Track` 等稳定结构，再交给上层。

### 4.5 界面接线

- 新功能优先做成 `presentation/renderer/features/<name>.js` 的 feature 工厂，并在 `app.js` 的 `presentationScope` / `presentationFeatures` 装配；不要把新逻辑继续堆进 UI 事件函数。
- feature 可以直接 import `domain/index.js` / `application/...`；运行状态和跨 feature 回调才通过 scope 传递。
- 展示层可保存自己的临时 UI 状态（例如 loading、滚动位置），但不能成为业务规则的唯一来源。
- 新 feature 文件尽量保持在 300–500 行内；超过后按子视图或子流程继续拆。避免把已有的大文件再扩大。

### 4.6 测试与文档

```bash
npm test                                  # 纯逻辑单元测试，不联网
npm run test:live:core                    # 搜索、播放、队列、浏览器、重启
npm run test:live:autonext                # 真实视频自然结束后队列接管
npm run test:live:playback-fixes          # 进度重置 + ended 拦截回归
npm run test:live:priority                # 优先账号（未登录检查）
npm run test:live:playlist                # 歌单导出/导入
npm run test:live                         # 全部真实联网 E2E，约 4–5 分钟
```

- 纯逻辑优先写/改 `tests/*.test.js`；需要验证 Electron 界面、网络或真实 B 站行为时，加到 `tests/live-*.cjs`，并在 `package.json` 提供独立脚本。
- 联网测试一律使用 `makeProfile()` / `BILITUNE_USER_DATA` 临时配置，不修改真实用户资料或账号。测试结束清理临时目录。
- 相关行为变化时更新 README 对应章节和测试清单；边界或术语变化时更新 `ddd.md`。
- 默认不提交 `test-results/`、`dist/` 或临时 profile。

## 5. 完成前检查清单

- [ ] 规则写在正确的层，界面没有复制限制/阈值/计算。
- [ ] domain 没有 import Electron、DOM、fs 或网络；上一层的应用用例没有中文 UI 提示。
- [ ] 新增/修改的纯逻辑有单元测试；界面或真实站点行为有 live 回归。
- [ ] 旧 JSON 数据、旧设置和旧命名仍有兼容路径（需要时补 sanitize 测试）。
- [ ] 测试通过；改动范围不包含无关重构。
- [ ] README、术语或边界文档已按影响更新。

## 6. 当前过渡状态，不要误当成目标

- `favorites.js` 仍较大，收藏夹同步/歌单导入的部分编排尚未全部迁入 application；新需求不要继续在它里面堆业务规则。
- 播放队列不变量、搜索首屏编排还有一些在 feature；领域层目前主要覆盖排序、收藏夹/歌单规则、播放序列和优先账号。
- `presentationScope` 仍有延迟绑定；这是表现层内部的组合手法，不是业务依赖的存放处。
- 先在这些位置保持现有行为并新增测试，再逐步迁移；不要借一个新需求顺手重写整层。

## 7. 一个具体走法

假设下次需求是“播放队列最多保留 200 首”：

1. 在 domain/playback 找到队列上限规则（目前队列规范化还分散在应用状态/store，先把它变成可导出的领域常量/函数并写单元测试）。
2. 如需多个步骤，新增 application 用例，返回数值/结果码。
3. `library-views` 只读取展示文本，`playback` 在加入队列时调用用例。
4. 加 domain 单元测试和一条 live 回归（插入第 201 首被拒绝、移除后可再添加）。
5. README 的队列说明和 ddd.md 的术语/边界（若变化）一起更新。
