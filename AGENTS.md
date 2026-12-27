# AGENTS.md

修改这个仓库前，先读：

- [DDD 学习与架构说明](docs/architecture/ddd.md)：子域、通用语言、依赖方向。
- [新需求开发规范](docs/architecture/development-guide.md)：需求归属、改动顺序、测试与完成清单。

关键约束：

- 领域规则放 `src/domain/`；用例编排放 `src/application/`；B 站、Electron、文件读写放 `src/infrastructure/`；界面状态和事件放 `src/presentation/`。
- 不要在 renderer 复制领域限制或规则；优先复用 domain/application 的函数和稳定结果码。
- 原生 ESM：`.js` 相对导入带扩展名；sandboxed preload 保持 `.cjs`。
- 完成前运行 `npm test`；涉及真实界面/网络时运行对应的 `npm run test:live:*`；行为变化同步 README 和架构文档。
