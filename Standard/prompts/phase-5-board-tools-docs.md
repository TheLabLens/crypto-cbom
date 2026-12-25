# Phase 5 提示词：看板升级 + 文档收敛 + 工具页核验与收尾（Demo 5）

> 在 Phase 4 验收通过后，将下方正文整体复制发送即可启动 Phase 5。

---

请先阅读 `Standard/网页设计标准.md` 中「看板界面 `/board`」「工具与展示」「文档与数据」三部分，以及现有 `web/src/pages/Board.tsx`、`web/src/pages/board.css`、`web/src/pages/Method.tsx`、`web/src/pages/Glossary.tsx`、`web/src/pages/Guide.tsx`、`web/src/App.tsx`。

本阶段执行 **Phase 5（最终阶段 · Demo 5）**：在现有基础上完成看板的 PQTracker 化升级、将 `method + glossary + guide` 合并至 `/method` 三 Tab 页、核验 5 个全宽工具页与数据/贡献页的跳转闭环，并清理临时 Demo 路由与冗余代码。

---

### 一、各页面重构位置与设置方式

#### 1. 看板界面（`web/src/pages/Board.tsx`、`web/src/pages/board.css`，路由 `/board`）
**原则：在现有 `Board.tsx` 骨架上做增量降噪与 PQTracker 化升级，不推倒重来。**
- **顶部工具条升级**：
  - 保留视图切换：`按赛道 (type)` | `按风险等级 (grade)`。
  - **新增「显示闭源机构（CEX / 托管）」开关**（默认关闭或将 CEX/Custody 独立归在最末尾「闭源观测（仅 SDK）」分区，让开源生态主体更干净，彻底避免与开源协议混排）。
  - 保留筛选 Pills（`全部` / `高风险` / `低风险` / `抗量子先行` / `AI 数学` / `仅 SDK`）。
- **全景瓦片升级（参考 PQ Tracker）**：
  - 每个项目瓦片内补充超紧凑的**证据强度微型刻度**（区分链上/源码实证 vs 仅依赖/声明 vs 仅 SDK 虚线框），悬停或选中态反馈更清晰。
  - 赛道分组标题支持点击直接跳往对应的新赛道页（`L1/L2` → `/chains?tab=L1|L2`，`Wallet` → `/wallets`，`Bridge` → `/bridges`，`DeFi` → `/defi`，`ZK` → `/zk`）。
- **右侧项目诊断侧栏（`?focus=:projectId`）**：
  - 统一接入 Phase 0 的 `GradeBadge`、`RiskMicroBars`、`EvidenceTicks`，保持「打开完整报告 →」按钮醒目直达 `/project/:id`。
- **底部专项分析区**：
  - 将原本藏在最底部的「声明 vs 代码差异（Claim Gap）」提升为与三大 Tab 并列的一级 Tab：
    `数学敏感 (math)` | `Shor 替代 (shor)` | `抗量子先行 (pqc)` | `声明 vs 代码差异 (gap)`
  - 保持所有实体名可点进诊断侧栏或对应档案。

#### 2. 方法与术语三合一页（`web/src/pages/Method.tsx`，路由 `/method`）
- **页头**：`IconMethod` + 标题「方法与术语」+ 简洁导语。
- **顶部 3 个 Radix `Tabs`（同步 URL query `?tab=method|glossary|guide`）**：
  1. **`评分与证据方法`（默认 `?tab=method`）**：保留现有 `Method.tsx` 全部内容（证据分级、评分公式、基准校准、覆盖统计、常量敏感性与全部常量折叠项）。
  2. **`双语术语表`（`?tab=glossary`）**：内嵌复用 `Glossary.tsx` 的完整检索与分栏词条详情，兼容 `?term=:termId` 深链（当 URL 含 `term` 参数时自动切到 `glossary` Tab 并展开对应词条）。
  3. **`新手看懂报告`（`?tab=guide`）**：内嵌复用 `Guide.tsx` 的 Ethereum 分步交互导览。
- **旧路由重定向兼容**：
  - `#/:lang/glossary`（含 `?term=...` 或 `/glossary/:termId`）→ 自动重定向至 `#/:lang/method?tab=glossary&term=...`。
  - `#/:lang/guide` → 自动重定向至 `#/:lang/method?tab=guide`。
  - 全站正文中所有 `<Term>` 术语悬停与点击跳转保持 100% 正常。

#### 3. 工具与展示（5 页）+ 数据与贡献（2 页）核验
- 检查以下页面在新版顶栏下的布局、全宽无页脚设置（`atlas`、`matrix`）及返回/互跳链接：
  - `/atlas`（自由探索星图）、`/compare`（项目对比）、`/matrix`（原语矩阵）、`/applications`（应用依赖）、`/flow`（证据流）
  - `/data`（数据与 MCP）、`/contribute`（提交线索）
- 检查 `SearchPalette`（全局搜索 `⌘K`）：确保「页面快捷入口」已更新为新版结构（`主界面`、`看板`、`链`、`钱包`、`跨链桥`、`DeFi`、`ZK`、`密码学库`、`密码学原语`、5 个工具页、3 个文档页），且仍能搜到全部 247 个项目（含 `Infra` 与 `CEX/Custody`）、888 个库与 135 个原语。

#### 4. 收尾清理
- 移除 Phase 0 的临时 `#/:lang/demo` 预览路由与 `Demo.tsx`（或确认是否保留为开发模式专用）。
- 更新 `web/FRONTEND_BASELINE.zh-CN.md`（或标注新版本基线），避免文档过期。

---

### 二、验收标准

- [ ] **看板升级验收**：`/board` 开源与闭源机构切分清晰，4 个底部 Tab（含 `声明 vs 代码差异`）切换流畅，赛道标题正确跳往新赛道页。
- [ ] **方法三合一与术语闭环**：`/method` 三个 Tab 切换正常，任意正文点击 `<Term>` 术语能准确打开 `/method?tab=glossary&term=...` 并定位到对应词条；旧链接 `/glossary`、`/guide` 重定向无误。
- [ ] **全局搜索更新**：按 `⌘K` 可搜到所有新赛道页、工具页、文档页以及全部 247 个项目（含 Infra 和 CEX/Custody）。
- [ ] **全站回归验证**：
  - `npm run build`（含 `tsc --noEmit`）零报错；
  - `npm run test:unit` 全部通过；
  - 若环境允许，运行 `npm run test:e2e`（并更新因路由变更而失效的选择器/断言）。
- [ ] **明暗主题与中英文全检**：抽查全部一级顶栏入口与下拉入口，确保无缺失 i18n key、无布局溢出、无控制台报错。

### 三、交付总结
完成后请汇报：
1. 本阶段改动文件清单与测试运行结果；
2. 整个重构后的最终路由表与旧路由重定向对照；
3. 是否还有需要进一步微调的视觉细节或遗留项。
