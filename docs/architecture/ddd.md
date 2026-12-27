# BiliTune 的 DDD 学习与架构说明

更新：2026-12-27

执行细则（新需求怎么判断归属、按什么顺序改、怎么测试和验收）见 [BiliTune 新需求开发规范](development-guide.md)。

## 1. 学习依据

- Eric Evans, [DDD Reference](https://www.domainlanguage.com/ddd/reference/) —— 领域驱动设计的模式速查，原始定义来自《Domain-Driven Design》。
- Martin Fowler, [Domain Driven Design](https://martinfowler.com/bliki/DomainDrivenDesign.html)、[Bounded Context](https://martinfowler.com/bliki/BoundedContext.html)、[DDD Aggregate](https://martinfowler.com/bliki/DDD_Aggregate.html)。
- Microsoft Learn, [Use domain analysis to model microservices](https://learn.microsoft.com/en-us/azure/architecture/microservices/model/domain-analysis) 与 [Use tactical DDD to design microservices](https://learn.microsoft.com/en-us/azure/architecture/microservices/model/tactical-domain-driven-design)。

这些资料里最该先记住的不是“分层目录”，而是三件事：

1. **模型要贴近业务语言。** 代码里的 `PriorityAccount`、`FavoriteCollection`、`PlaybackQueue` 应与用户说出的词一一对应，而不是变成 `DataItem`、`Helper`。
2. **边界比目录重要。** 一个边界里的模型是一个一致的整体，跨边界只交换最小信息；优先搜索、音乐库、B 站连接不是同一个模型。
3. **业务规则放进模型或领域服务，不藏在页面事件里。** 例如“同时最多启用 5 个优先账号”应该由优先账号的模型保证；界面只负责把结果讲给用户。

DDD 也不是要求微服务、CQRS、事件总线或每个名词一个类。BiliTune 是一个本机单进程桌面应用，适合用**模块化单体**：用代码边界和依赖方向表达领域边界，生命周期仍由 Electron 管理。

## 2. 子域与边界

| 子域 | 类型 | 负责的业务 | 不负责 |
|---|---|---|---|
| 优先发现（Priority Discovery） | 核心域 | 配置常听的 UP 主、最多同时启用 5 个、账号内搜索、综合排序与权重、使用归属 | 播放器本身、收藏夹写入、B 站请求细节 |
| 音乐库（Library） | 支持域 | 播放队列、最近播放、收藏夹分类、只读导入、歌单文档、分卷命名 | 搜索排序、向 B 站写收藏 |
| Bilibili 连接 | 通用域/外部集成 | 站内搜索、视频信息、WBI 签名、内嵌网页播放与登录 | 优先账号的启用规则、收藏夹名称规则 |
| 本机持久化与 Electron 外壳 | 通用域 | JSON 文件读写、窗口、IPC、剪贴板、系统快捷键 | 任何业务判断 |

优先发现是本项目的核心域：它区分了 BiliTune 与“普通网页套壳”。音乐库是支撑它的必要能力，而 B 站连接和文件格式可以替换，不应反过来支配领域模型。

`BiliTune` 的上下文关系可以简化成：

```text
                    ┌──────────────────────────────┐
                    │  优先发现 Priority Discovery  │
                    │  账号名单、启用上限、搜索排序  │
                    └───────────────┬──────────────┘
            使用 Track 标识           │ 提供候选与排序
┌──────────────────────────────┐     │     ┌─────────────────────────────┐
│ 音乐库 Library               │─────┘     │ Bilibili 连接（ACL）         │
│ 队列、最近、收藏夹、歌单导入    │<─────────│ 搜索/视频/网页播放/登录       │
└───────────────┬──────────────┘           └──────────────┬──────────────┘
                │                                          │
                └──────────────┬───────────────────────────┘
                               │
                    ┌──────────▼───────────┐
                    │ 本机存储 / Electron 外壳 │
                    └──────────────────────┘
```

边界之间只靠稳定的 ID 交流：`bvid` 标识视频，`mid` 标识 UP 主。BiliTune 不需要把 Bilibili 的原始 JSON 结构当作自己的领域模型；基础设施层负责把它翻译成应用需要的 `Track`、账号快照与搜索结果。

## 3. 通用语言（Ubiquitous Language）

| 词 | 在本项目中的含义 |
|---|---|
| Track | 可播放的一条视频记录：BVID、标题、作者、封面、时长等；身份是 BVID |
| Queue / Current track | 用户排队的 Track 列表，以及当前正在播放的 BVID |
| PlaybackSequence | 队列的下一首/上一首与循环模式规则 |
| PriorityAccount | 用户愿意优先查询的 UP 主，按 `mid` 识别，可启用或停用 |
| PriorityAccountRoster | 有顺序的优先账号整体：最多保存 50 个；同时最多启用 5 个；最多只展示 5 条优先结果 |
| Priority usage / attribution | 哪个账号的搜索命中了候选，以及视频实际播放后归因给哪个账号 |
| FavoriteCollection | 本地收藏夹分类：全部、某个自建分类，或只读的导入分类 |
| FavoriteFolderTitle | 在 B 站侧对应的 `BiliTune-<分类名>-<两位卷号>` 名称及分卷规则 |
| Playlist document | BiliTune 导出的 JSON 歌单及其导入校验 |
| Search mode | `prefer`（优先结果置顶，全站补齐）或 `only`（只看优先账号） |
| Search ranking | 全站 4:3:3 与优先账号 9:1 的加权规则；短时长降权 |

## 4. 分层和依赖方向

目标结构是“领域与界面分开、业务规则可独立测试”：

```text
src/
  domain/                      # 纯规则、模型、领域服务；不依赖 Electron、DOM、fs
    priority/                  # 优先账号、启用上限、使用统计
    discovery/                 # 相关性与排序
    library/                   # Track、收藏夹、歌单文档、分卷命名
    playback/                  # 重复模式、下一首/上一首
    index.js                   # 域的公开入口
  application/                 # 用例编排：读取/修改哪个聚合，调用哪些端口
  infrastructure/              # Bilibili API、内嵌网页、本机 JSON、Electron 主进程
  presentation/                # renderer：DOM、视图、事件，不拥有领域规则
```

依赖只能向内：

- `presentation`、`infrastructure` 可以依赖 `application` 和 `domain`。
- `application` 可以依赖 `domain`，并通过端口接口使用外部能力。
- `domain` 不 import Electron、DOM、文件系统、`fetch`，也不认识页面状态。
- 组合根（Electron main 与 renderer boot）负责把具体实现接到应用服务上。

这里的“端口”先用清晰的函数参数和普通对象表达，不引入 Spring 式容器。仓库接口只在实际带来可替换性与测试收益时抽象，避免为了像 DDD 而多写样板。

## 5. DDD 模式在 BiliTune 里的用法

### 实体与值对象

- `Track`：有 `bvid` 身份，保留展示所需的最小字段。跨边界传递的是 Track 快照，不传 B 站完整响应。
- `PriorityAccount`：有 `mid` 身份；名称、头像、粉丝数是该账号的快照；启用状态是该用户名单里的选择。
- 排序权重、重复模式、分卷名等用不可变值/规则函数表达，不让“当前页面状态”渗进规则。

### 聚合与一致性边界

- **优先账号名单**是一个聚合适配器：保证 `mid` 不重复、保持用户排序、最多保存 50 个、最多启用 5 个。任何“添加”“启用”“移除”“移动”都必须经过这个名单模型，而不是页面直接 push。
- **收藏夹**负责名称长度、内置/导入分类的区别、分卷解析与数量限制；B 站收藏夹同步是一次跨系统用例，失败不回滚已成功的收藏，符合现有产品规则。
- **播放队列**负责当前 BVID 必须在队列中、队列上限、最近播放保留顺序。本轮已把上一首/下一首与循环策略抽为纯领域规则；队列本身仍是 renderer feature，尚未整体迁入领域。

### 应用服务与领域服务

- 应用服务负责“做一件事”的流程。本轮已落地 `application/priority-accounts.js` 的添加、启用/停用、移动、移除；导入歌单、开始播放等仍由 renderer feature 编排，后续继续迁移。
- 领域服务承载不属于单个实体的规则：优先账号排序权重、账号候选与全站候选的合并去重、歌单文档解析。
- 例如：`addPriorityAccount` 的“是否变启用”由名单规则决定；renderer 只负责调用并显示结果，不再在事件处理器中复制 `length >= 5`。

### DDD 明确不强制什么

- 不为每个名词创建 class/Repository。
- 不为了“纯”把 Electron、Bilibili API 或 JSON 格式包装成抽象接口而不使用。
- 目前不引入事件总线、CQRS、微服务；单进程内的函数调用和不可变结果已经足够。等出现跨边界异步一致性需求时再考虑领域事件。
- 持久化数据继续保持现有 JSON schema，先做行为不变成的模块迁移，再逐步把规则迁入领域。

## 6. ESM 决策

2026-12-27 实测：

- 系统 Node `v22.22.2`、Electron 45 自带的 Node `v24.24.0` 均支持 ESM。
- Electron 主进程可用 `"type": "module"` + ESM 入口启动。
- renderer 的 `file://` 页面可加载 `<script type="module">` 并成功 import 本地模块。
- sandboxed preload 继续使用 `.cjs`，因为它需要 `contextBridge` 和 CommonJS 的受支持约定，不强改 ESM。

因此去掉 renderer 的两个全局脚本依赖，使用原生 ESM 模块和相对导入；不引入 bundler。Electron 入口文件和测试也切换到 ESM。Node 端到端脚本仍可用 `.cjs` 运行，直接测试真实应用。

## 7. 迁移步骤与验收

本轮按以下顺序完成了迁移：

1. 先做 ESM 基线：`package.json`、主进程、renderer、preload 路径、测试同步切换，确保行为不变。
2. 把 `player-core.js` 按子域拆成 `domain/` 模块，公开入口只导出领域 API。
3. 把优先账号的添加、启用、移除、移动提取到应用服务，renderer 改为调服务；同时保留现有提示文案和持久化结果。
4. 把基础设施移入 `infrastructure/`，渲染层移入 `presentation/`，入口和 README 路径同步更新。
5. 把界面按视图拆成模块，降低 renderer 单文件的职责密度；保持 DOM 结构和文案不变。
6. 每步运行 `npm test` 与 Electron 界面检查；最后做一次完整流程回归（启动、视图、优先账号上限、搜索交互）。

验收比“目录长得像 DDD”更重要：

- 领域模块不 import Electron、DOM 或文件；域测试不启动 Electron。
- 同时启用的优先账号上限有单一的领域规则和测试，界面不重复实现判断。
- renderer 不再访问 `require`/Node 能力，主进程不包含页面拼装。
- 功能行为、JSON 数据和既有用户偏好保持兼容。

## 8. 本轮落地结果（2026-12-27）

已落地：

- ESM 基线：`package.json` 改为 `"type": "module"`，主进程入口和全部 `.js` 源码/单元测试使用 ESM；renderer 使用 `<script type="module">`，两个 sandboxed preload 保持 `.cjs`。不引入 bundler。
- 领域层：原 887 行 `player-core.js` 拆为 11 个 `domain/` 文件，`domain/index.js` 对外仍提供原来的 63 个公共符号；旧 `shared/player-core.js` 已删除。
- 应用层：`application/priority-accounts.js` 封装优先账号的添加、启用/停用、移动、移除、启用上限和配置上限；renderer 的事件处理器只映射结果码并显示提示。
- 分层目录：主进程、preload、B 站适配器和 JSON 持久化移入 `infrastructure/`；renderer 移入 `presentation/`；`package.json` 入口和全部相对导入同步更新。
- renderer 拆分：`app.js` 从 **5127 行降到 1394 行**；`presentation/renderer/features/` 下按功能拆出 `library-views.js`（838 行）、`accounts.js`（684 行）、`search.js`（807 行）、`favorites.js`（1307 行）、`playback.js`（570 行）。feature 通过 `presentationScope` 在组合根装配，跨 feature 依赖延迟绑定；领域层不参与这种装配。
- 验证：`npm test` **56 项通过**；Electron 冒烟覆盖导航与优先账号上限（7 个配置、5 个启用时第 6 个被拦截，停用一个后可启用）；联网核心 E2E **15/15 通过**（搜索、排序/筛选、真实播放、暂停、拖动进度、队列、切歌、浏览器视图、登录入口、重启恢复）。

尚未迁完的部分（下一步的明确工作，而非已宣称完成）：

- `favorites.js` 仍较大（1307 行），收藏夹同步/歌单导入的用例编排还在 presentation；可继续按「同步用例 / 只读导入用例 / 收藏夹视图」拆开，并把用例迁入 application。
- 播放队列的不变量、搜索的首屏编排还留在 renderer feature；领域层目前只承载排序、歌单/收藏夹数据规则、播放序列等纯规则。
- `presentationScope` 的延迟绑定是 presentation 层为处理循环依赖采用的务实做法；如果继续演进，应通过显式用例依赖替换掉更多 late-bound 函数。
