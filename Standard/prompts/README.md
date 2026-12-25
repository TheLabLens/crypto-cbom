# crypto-cbom 前端重构分阶段提示词索引

所有阶段的唯一设计基线文档为 [`Standard/网页设计标准.md`](../网页设计标准.md)。  
本目录将完整重构拆分为 **6 个独立阶段（Phase 0 – Phase 5）**，每个阶段都遵循 **「先做可运行 Demo → 视觉与交互验收微调 → 确认后再进下一阶段」** 的节奏。

## 阶段总览与执行顺序

| 阶段 | 文件 | 核心交付物（Demo） | 建议执行方式 |
|---|---|---|---|
| **Phase 0** | [phase-0-nav-and-components.md](./phase-0-nav-and-components.md) | 顶栏平铺导航 + 路由骨架 + Icon 与 4 个核心微图形组件 + `#/zh/demo` 预览页 | 直接整篇复制发送 |
| **Phase 1** | [phase-1-home.md](./phase-1-home.md) | 主界面 `/`（ETHBEAT 风：KPI 条 + 可点击交互星图 + 量子/AI 双风险卡 + 赛道速览） | Phase 0 验收通过后发送 |
| **Phase 2** | [phase-2-tracks.md](./phase-2-tracks.md) | 先做 `/chains`（L1/L2）模板 Demo，确认后再铺开 `/wallets` `/bridges` `/defi` `/zk` | Phase 1 验收通过后发送（内含 2A/2B 两步暂停点） |
| **Phase 3** | [phase-3-project-detail.md](./phase-3-project-detail.md) | 项目详情页 `/project/:id`（Hero 摘要卡 + 右侧粘性编号 TOC + 6 个递进章节） | Phase 2 验收通过后发送 |
| **Phase 4** | [phase-4-cryptography.md](./phase-4-cryptography.md) | 密码学库 `/libraries`（融合单点依赖）+ 密码学原语 `/primitives` + 两个详情页 | Phase 3 验收通过后发送 |
| **Phase 4B** | [phase-4b-project-logos.md](./phase-4b-project-logos.md) | 247 个项目 Logo 离线抓取本地化 + `<ProjectLogo />` 全站接入 | Phase 1–4 合并后发送 |
| **Phase 5** | [phase-5-board-tools-docs.md](./phase-5-board-tools-docs.md) | 看板 `/board` 升级 + `/method`（合并 method/glossary/guide）+ 工具页校验 + 清理 Demo 路由 | Phase 4B 验收通过后发送 |
| **Phase 6** | [phase-6-sidebar-layout.md](./phase-6-sidebar-layout.md) | 外壳升级为 ETHBEAT 式左侧固定边栏 + 极简顶栏（底部放 GCC/GitHub/Twitter 等） | Phase 5 全部验收完成后发送 |

## 全阶段共通铁律

1. **视觉风格不换皮**：严格沿用 `web/src/styles.css` 现有 Design Tokens（`--bg`、`--bg-raised`、`--line`、`--accent`、`--grade-A..E`、`--q-*`、`--ev-*`、`IBM Plex Sans / Mono`），同时支持明暗主题与中英文双语。
2. **数据 100% 真实**：所有数字、列、徽章均取自 `web/public/data/` 现有导出文件，禁止虚构后端不存在的字段。
3. **Demo 先行、逐阶段停顿**：每阶段完成后必须停下汇报改动文件、预览路径与待确认项，等人工验收调整后再进入下一阶段。
4. **每次交付必过构建与单测**：每阶段结束前必须在 `web/` 目录执行 `npm run build` 和 `npm run test:unit` 并确认全部通过。
