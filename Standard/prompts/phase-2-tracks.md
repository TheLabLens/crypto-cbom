# Phase 2 提示词：五大赛道列表页（先做 `/chains` 标杆 Demo 2A，确认后再铺开 2B）

> 在 Phase 1 验收通过后，将下方正文整体复制发送即可启动 Phase 2。

---

请先阅读 `Standard/网页设计标准.md` 中「链 `/chains`」「钱包 `/wallets`」「跨链桥 `/bridges`」「DeFi `/defi`」「ZK `/zk`」五个章节，以及现有 `web/src/pages/Type.tsx`、`web/src/pages/Projects.tsx`、`web/src/components/DataTable.tsx`、`web/src/components/CompareBar.tsx` 和 `web/src/components/Metrics.tsx`。

本阶段分 **两步执行**：
- **Step 2A（Demo 2）**：先抽离可复用的赛道列表模板 `TrackListPage`，并**只完整实现 `/chains`（含 `L1` / `L2` 两个大 Tab）**，暂停等我验收调整。
- **Step 2B**：待我确认 Step 2A 的布局、列宽与交互后，再将定稿模板铺开到 `/wallets`、`/bridges`、`/defi`、`/zk`。

**本次先只做 Step 2A（通用模板 + `/chains`），完成后立即暂停汇报！**

---

### 一、通用赛道模板 `TrackListPage` 布局与组件设置（`web/src/components/TrackListPage.tsx`）

所有 5 个赛道页共用 `.page.wide` 容器，自上而下分为 **4 个标准区块**：

#### 区块 1：赛道页头与内嵌说明横幅（借鉴 ETHBEAT 分类定义条）
- **位置**：页面最顶部。
- **内容**：
  - 左侧：赛道 Icon（`22px`）+ H1 赛道名称 + 项目数徽章。
  - 若有页内大 Tab（如 `/chains` 的 `L1 (79)` / `L2 (38)`，或 `/zk` 的 `全部` / `证明系统与框架` / `隐私协议`）：放在标题正下方，使用 Radix `Tabs` 或分段 Pill 控件，切换时同步更新 URL query（如 `?tab=L2`）便于分享。
  - **一句话赛道说明横幅**：紧贴 Tab 下方，浅底（`--bg-raised`）+ 左侧 `3px` `--accent` 竖线，用 1–2 行人话说明该赛道最核心的密码学风险特征（支持中英文与通俗/专业模式）。

#### 区块 2：顶部 4 个赛道核心指标卡（4 列网格，窄屏 2×2）
- **位置**：说明横幅正下方。
- **设置**：每张卡使用 `--bg-raised` + `1px solid var(--line)`，展示赛道专属的 4 项聚合 KPI（均从当前筛选后的赛道项目动态计算）：
  1. **项目总数与 A–E 等级分布条**（内置紧凑 `GradeStrip`）
  2. **量子风险（Shor 暴露占比）**（占比数字 + 细进度条）
  3. **高频核心原语 / AI 数学命中数**（可点击原语 Pills）
  4. **单点依赖 Top 3 底层库**（复用 `groupSinglePoints`，点击库名直达 `/library/:purl`；DeFi 页此处可改为「Aave V3 应用依赖全景」直达入口）

#### 区块 3：紧凑工具栏（单行 Flex，自动折行）
- **位置**：KPI 区下方、主表正上方。
- **控件**：
  - 关键词搜索框（按项目名、原语名实时过滤）
  - 快捷筛选 Pills（如：`全部` / `高风险 (D–E)` / `AI 数学关注` / `含链上实证` / 赛道专属筛选）
  - 右侧：`导出 CSV` 按钮 + 当前命中计数（`显示 X / Y 项`）

#### 区块 4：精简主表（复用 `DataTable` + `CompareBar`）
- **位置**：页面主体。
- **通用规则**：
  - 严格控制在 **6–7 列**，每行最左侧保留勾选框（复用 `CompareCheck` + 底部 `CompareBar`，勾选 2–4 个项目可直接跳 `/compare?ids=...`）。
  - 所有数值列与评级列支持点击表头排序；整行点击或按 Enter 跳转 `/project/:id`。
  - 窄屏支持横向滚动，首列（项目名称）固定或优先清晰展示。

---

### 二、Step 2A 标杆页 `/chains` 定制列配置

顶部两个大 Tab：**`L1`（默认）** 与 **`L2`**（数据取 `category === 'L1'` 与 `category === 'L2'`）：

1. **链名称**（加粗主文字 + 勾选框；若存在 `archived_upstream` 等特殊 tag 显示轻量角标）
2. **综合等级**（`GradeBadge`，同时显示 `A–E` + 风险分 `R`，按 `R` 排序）
3. **四维风险**（`RiskMicroBars`，展示 `Q / S / F / C`）
4. **核心密码学原语**（最多显示 3 个高频/高危原语 Pill + `+N`；**L2 Tab 优先排序置顶显示证明系统原语**如 `BN254 / KZG / Poseidon / STARK`）
5. **量子与 AI 数学**（显示 `qSurface` 暴露原语数 + 若命中 AI 数学关注则附 `RiskTag`）
6. **单点库 / 仓库**（显示单点库数与总仓库数；L2 Tab 悬浮或副行补充 `node_client / contracts` 覆盖情况）
7. **最强证据**（`EvidenceTicks` 4 格刻度条）

---

### 三、Step 2B 铺开清单（仅在 Step 2A 验收通过后执行）

复用 `TrackListPage`，按 `Standard/网页设计标准.md` 配置其余 4 页定制列：
- **`/wallets`**：`钱包名称 + 形态标签(hardware_wallet/mpc/AA)` | `GradeBadge` | `签名与密钥原语` | `Q & S 风险` | `扫描范围(wallet 源码 vs 仅 SDK)` | `EvidenceTicks`
- **`/bridges`**：`跨链桥名称` | `GradeBadge` | `验证与证明原语` | `量子/AI 数学标注` | `覆盖组件(contracts + service + onchain)` | `单点库数 & EvidenceTicks`
- **`/defi`**：`协议名称(Aave V3 带「应用全景」角标直达 /applications)` | `GradeBadge` | `核心密码学原语` | `Q & S 风险` | `链上检测 / 合约仓库数` | `EvidenceTicks`
- **`/zk`**：顶部快捷切换 Pill（`全部` / `证明系统与框架` / `隐私协议`）；列：`项目名称` | `GradeBadge` | `证明系统与曲线原语` | `AI 数学状态(RiskTag)` | `量子安全性(Shor vs 抗量子)` | `角色定位 & EvidenceTicks`

---

### 四、验收标准

- [ ] **Step 2A 验收**：`#/zh/chains` 与 `#/en/chains` 的 L1/L2 Tab 切换流畅且同步 URL；4 个 KPI 随 Tab 动态刷新；7 列信息对齐清晰不拥挤；勾选 2–4 条链可正常发起对比；点击任意行正确进入 `/project/:id`。
- [ ] **Step 2B 验收（确认后执行）**：`/wallets`、`/bridges`、`/defi`、`/zk` 全部上线，顶栏对应入口高亮准确，无冗余列或空白占位。
- [ ] **双语、双主题与响应式**：中英文切换无溢出，明暗主题对比度清晰，手机端表格可正常滑动查看。
- [ ] **构建与单测通过**：`npm run build` 与 `npm run test:unit` 全部通过。

### 五、交付停顿要求
完成 **Step 2A（`/chains` Demo）** 后**立即暂停**，汇报预览链接与待确认的列宽/信息密度问题；等我确认后再继续执行 **Step 2B**。
