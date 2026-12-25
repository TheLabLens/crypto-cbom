# Phase 3 提示词：项目详情页 `/project/:id` 重构（Demo 3，三栏审计报告）

> 在 Phase 2 验收通过后，将下方正文整体复制发送即可启动 Phase 3。

---

请先阅读 `Standard/网页设计标准.md` 中「项目详情页（`/project/:id`）」部分，以及现有 `web/src/pages/Project.tsx`、`web/src/components/SectionNav.tsx`、`web/src/components/report.tsx`、`web/src/components/nextSteps.tsx`、`web/src/components/peers.tsx` 和 `web/src/components/UseData.tsx`。

本阶段只执行 **Phase 3（Demo 3）**：重构 `web/src/pages/Project.tsx` 为结构极度清晰、借鉴 ETHBEAT **「右侧粘性编号目录 TOC」** 的统一项目审计报告页，全站 247 个项目自动复用。**不要修改其他页面。**

---

### 一、页面整体布局与各组件位置、设置方式

#### 整体双栏骨架（`.page.report` 升级）
- **桌面端（`≥ 1120px`）**：主内容区（左，最大宽 `880px–920px`）+ **右侧粘性编号目录 TOC（宽 `210px`，`position: sticky; top: calc(var(--header-h) + 24px)`）**，中间间距 `32px`。
- **窄屏（`< 1120px`）**：自动收为单栏，目录 TOC 变为顶部紧凑横向可滚动锚点条（复用/改造 `SectionNav`）。
- **顶部面包屑**：`← 返回 [所属赛道名]`（例如 L1/L2 返回 `/chains?tab=L1|L2`，Wallet 返回 `/wallets`，Bridge 返回 `/bridges`，DeFi 返回 `/defi`，ZK 返回 `/zk`，其他返回 `/board`）。

#### 首屏 Hero 摘要卡（位于 TOC 编号章节之前，全宽置顶）
- **闭源/仅 SDK 提示条（条件显示）**：当 `score.scope === 'sdk_only'` 或分类为 `CEX / Custody` 时，在摘要卡最顶部显示醒目柔和提示条：「核心系统闭源或仅公开外围仓库：本档案仅覆盖公开的 SDK、储备金证明（PoR）或部分组件」。
- **左侧主体（约 65% 宽）**：
  - 项目名称（H1）+ 赛道胶囊 + 特殊标签（如 `hardware_wallet`、`mpc`）+ 关联项目链接（`affiliations`）。
  - 一句话核心结论（取自 `explanations.grade[0]` 或 `project.description`）。
  - **外部资源与快捷操作 Pills 条（带统一细线 Icon）**：
    - `官网` / `GitHub` / `文档`（有 URL 才显示）
    - `同类对比`（跳 `/compare?ids=...`）
    - `在星图中定位`（跳 `/atlas?focus=project:<id>`）
    - `应用依赖全景`（若在 `formal.json` 中存在映射，如 `aave-v3`、`lido`，高亮显示并跳 `/applications?node=...`）
    - `提交纠错`（复用 `LeadMenu`）
- **右侧评分核心卡（约 35% 宽）**：
  - 大号 `GradeBadge`（等级 `A–E` + 风险分 `R` + 评分状态/置信度）。
  - 紧凑展示 `Q / S / F / C` 四维分值条 + `EvidenceTicks` 最强证据刻度 + `qSurface` 量子暴露原语数。

#### 6 个递进编号章节（同步映射至右侧粘性 TOC，无数据的章节自动隐藏并从 TOC 剔除）
严格遵循 **「结论 → 拆解 → 清单 → 依赖 → 证据 → 导出」** 的单向阅读逻辑：

1. **`01 报告解读与行动建议`（`#explain`）**
   - 复用 `Explanations` 展示 4–5 段带 `[[kind:id|label]]` 实体链接的人话解读。
   - 紧接其下展示 `NextSteps`（核查与迁移建议），清晰卡片化呈现，避免与正文混杂。
2. **`02 风险维度拆解`（`#dims`）**
   - 复用 `Dimensions` 展示 `Q / S / F / C` 四维得分条与拉分因素（`factors`）。
   - 下方保留紧凑 `PeerStrip`（同行位置标尺 + 一键「与同行对比」）。
3. **`03 密码学清单（CBOM · 按用途）`（`#purposes`）**
   - 复用并美化 `PurposePrimitives`，按 `node_client` / `contracts` / `wallet` / `proof_system` / `sdk` 等用途分组列出使用的原语。
   - 每个原语 Pill 附带紧凑的 `EvidenceTicks`（或证据色点）与量子/AI 数学状态标识，点击直达 `/primitive/:algoId`。
4. **`04 单点依赖与项目拓扑`（`#topology`）**
   - 上半区：复用 `SinglePointSankey`（支持图表/表格切换，点击库节点直达 `/library/:purl`）。
   - 下半区：可展开的「项目密码学拓扑图」（复用 `GraphCanvas` + `projectGraph`，默认折叠或精简高度，支持切换非生产依赖开关）。
5. **`05 证据与声明明细`（`#evidence`）**
   - **默认展开（不再藏在多层折叠面板里）**，使用 Radix `Tabs` 统一收纳为 **4 个带精确数量角标的 Tab**：
     - `原语与代码证据 (N)`：按算法族归组，展开查看组件、代码片段与行号。
     - `仓库与链上部署 (N)`：列出所有扫描仓库（角色、用途、语言、扫描状态、commit）+ 链上合约/预编译检测记录 + 入口可达明细（`entry_findings`）。
     - `全部声明 (N)`：展示官方声明、原文引用（`verbatim_quote`）与来源链接，并直观标注与代码实测是否一致。
     - `安全线索 (N)`：存在 `security_leads` 时显示，含发布日期与参考链接。
6. **`06 使用数据与导出`（`#use-data`）**
   - 复用 `UseData`，提供 JSON、CycloneDX、CSV、MCP 查询命令一键复制，以及底部 `提交线索 / 纠错` 快捷区。

---

### 二、验收标准

- [ ] **代表项目完整验证**：重点检查 `#/zh/project/ethereum`（大型 L1）、`#/zh/project/aave-v3`（带应用依赖与链上记录）、`#/zh/project/okx`（`sdk_only` 闭源提示条）、`#/zh/project/railgun`（ZK/隐私）四类项目，确认所有章节与条件渲染均正常。
- [ ] **右侧粘性 TOC 准确联动**：滚动页面时当前章节在 TOC 中自动高亮，点击 TOC 项平滑滚动至对应章节（且不被 60px 顶栏遮挡 `scroll-margin-top`）；保留 `?section=...` 深链跳转兼容。
- [ ] **面包屑返回准确**：从不同赛道进入项目详情页，顶部返回链接指向正确的赛道页。
- [ ] **双语、双主题与响应式**：桌面三/双栏与手机单栏均排版利落，代码片段、桑基图、Tabs 在明暗主题下均无样式错位。
- [ ] **构建与单测通过**：`npm run build` 与 `npm run test:unit` 全部通过。

### 三、交付停顿要求
完成 Phase 3 后**停止执行，不要开始 Phase 4**。请汇报：
1. 改动的文件与 6 个章节的组织说明；
2. 推荐预览的 3–4 个代表项目 URL；
3. 列出 2–3 个需要我确认的细节（如 Hero 摘要卡密度、证据 Tabs 默认展示哪一项、拓扑图默认展开还是折叠），等我确认后再进入 Phase 4。
