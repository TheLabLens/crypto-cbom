# Phase 0 提示词：顶栏平铺导航 + 路由骨架 + Icon 与核心微图形组件（Demo 0）

> 将下方正文整体复制发送即可启动 Phase 0。

---

请先阅读 `Standard/网页设计标准.md`（唯一设计标准），以及 `web/src/styles.css`、`web/src/components/Header.tsx`、`web/src/nav.ts`、`web/src/routes.ts`、`web/src/App.tsx` 和 `web/src/data.ts`。

本阶段只执行 **Phase 0（Demo 0）**：完成新版单层平铺顶栏导航、新路由骨架、统一 Icon 体系、4 个全站复用微图形组件，并搭建一个 `#/zh/demo` 预览页。**不要改动首页、看板、项目详情页或其他业务页面正文。**

---

### 一、各组件位置与设置方式

#### 1. 顶部导航栏（`web/src/components/Header.tsx`、`web/src/nav.ts`、`web/src/styles.css`）
- **整体形态**：单层固定高度（`var(--header-h)`，60px），沿用现有 `--bg-glass` + 底部 `1px solid var(--line)` 风格，三段式 Flex 布局（左品牌 / 中导航 / 右工具）。
- **左侧品牌区（`.header-brand`）**：
  - `crypto-cbom` Logo + 品牌字样（点击回 `#/:lang` 主界面）
  - 紧邻保留 `by GCC` 外部链接（指向 `https://www.gccofficial.org/`，新标签打开）
- **中间主导航区（Radix `NavigationMenu`）**：
  - **6 个平铺直链（纯文字，不加图标，保持 PQ Tracker 式的简洁；当前激活项用清晰的高对比底色或下划线高亮）**：
    1. `看板` → `#/:lang/board`
    2. `链` → `#/:lang/chains`
    3. `钱包` → `#/:lang/wallets`
    4. `跨链桥` → `#/:lang/bridges`
    5. `DeFi` → `#/:lang/defi`
    6. `ZK` → `#/:lang/zk`
  - **3 个轻量下拉菜单（触发器为「文字 + 小三角」，展开面板内每一项采用「左侧 16px 细线 Icon + 右侧标题与一句话说明」双行结构）**：
    1. `密码学 ▾`：
       - `密码学库`（`/libraries`）— 开源加密库与单点供应链依赖
       - `密码学原语`（`/primitives`）— 算法族、量子安全性与 AI 数学关注
    2. `工具与展示 ▾`：
       - `自由探索星图`（`/atlas`）
       - `项目对比`（`/compare`）
       - `原语矩阵`（`/matrix`）
       - `应用依赖`（`/applications`）
       - `证据流`（`/flow`）
    3. `文档与数据 ▾`：
       - `数据与 MCP`（`/data`）
       - `方法与术语`（`/method`）
       - `提交线索`（`/contribute`）
- **右侧工具区（`.header-tools`，保持现有功能）**：
  - `搜索 ⌘K` 按钮（打开 `SearchPalette`）
  - `通俗 / 专业` 切换开关
  - `中 / EN` 语言切换按钮
  - `GitHub` 图标链接
  - `明 / 暗主题` 切换图标按钮
- **响应式设置**：
  - `> 1100px`：中英文双语下所有 9 项导航单行完整展示，不换行、不挤压右侧工具区。
  - `≤ 1100px`：中间导航区保持水平滚动（保留右侧渐隐提示），搜索按钮自动收窄为图标+快捷键或纯图标。

#### 2. 路由骨架与兼容重定向（`web/src/routes.ts`、`web/src/App.tsx`、`web/src/i18n/`）
- 在 `PAGE_IDS` 中新增：`chains`、`wallets`、`bridges`、`defi`、`zk`、`demo`。
- 在 Phase 2 正式实现前，这 5 个新赛道路由先挂载轻量占位组件（或临时复用 `Type` 页并传入对应分类），确保点击顶栏任意入口都能正常打开、不落回首页。
- 保留全部旧路由可用（`type/:cat`、`single-points`、`glossary`、`guide`、`projects`、`quantum`、`ai-math`、`scores`、`onchain`、`lenses`），确保历史链接与现有测试不中断。
- 补齐 `web/src/i18n/zh.ts` 与 `web/src/i18n/en.ts` 中新增导航项与组件标签的双语词条。

#### 3. 统一 Icon 体系（`web/src/components/Icons.tsx`）
- 统一采用细线风格 SVG（默认 `size = 15`，`strokeWidth = 1.6`，`stroke="currentColor"`，`fill="none"`，可安装 `lucide-react` 并统一再导出，或手写精简 SVG 集以保持零臃肿）。
- 必须包含以下语义图标并导出具名组件：
  - **赛道类**：`IconChain`、`IconWallet`、`IconBridge`、`IconDeFi`、`IconZK`
  - **密码学与风险类**：`IconLibrary`、`IconPrimitive`、`IconSinglePoint`、`IconQuantum`、`IconAiMath`
  - **工具与文档类**：`IconAtlas`、`IconCompare`、`IconMatrix`、`IconApplications`、`IconFlow`、`IconData`、`IconMethod`、`IconContribute`
  - **操作类**：`IconExternal`、`IconDownload`、`IconFilter`、`IconCheck`、`IconChevronRight`

#### 4. 4 个全站复用微图形组件（`web/src/components/Metrics.tsx` + 配套样式）
全部复用 `web/src/styles.css` 现有颜色变量，适配明暗双主题与中英文：
1. **`GradeBadge`**（可复用并扩展现有 `report.tsx` 中的评级徽章）：
   - 位置：表格第二列、项目卡头部、详情页首屏。
   - 设置：左侧实心/高对比 `A–E` 等级方块（使用 `--grade-A..E` 与 `--grade-ink`），右侧可选显示等宽数字风险分 `R`（如 `B · 34.2`）；无评分时显示 `—`（`--grade-none`）。
2. **`RiskMicroBars`**：
   - 位置：赛道列表行内、看板诊断栏。
   - 设置：4 根紧凑横向/竖向等宽微条（总宽约 `72px–84px`，高 `16px`），依次对应 `Q（量子）`、`S（单点）`、`F（脆弱性）`、`C（置信度）`；鼠标悬停用 Radix `Tooltip` 显示四个维度的中文/英文全称与精确数值。
3. **`EvidenceTicks`**：
   - 位置：赛道列表最后一列、看板卡片、原语使用清单。
   - 设置：参考 PQ Tracker 的 **4 格离散刻度条**，从左到右代表证据最高到达层级：`1 声明 (claim)` → `2 依赖 (dep)` → `3 源码 (source/search)` → `4 链上 (onchain)`，高亮格数按 `EV` 掩码计算并用 `--ev-*` 对应色填充；当 `scope === 'sdk_only'` 时，用斜纹/虚线边框并附小字 `SDK`，悬停显示实际命中的全部证据类型。
4. **`RiskTag`**：
   - 位置：原语列表、ZK/量子/AI 数学卡、库单点标注。
   - 设置：紧凑圆角胶囊（`font-size: 11.5px`，`padding: 2px 7px`），支持 `variant`: `'shor' | 'grover' | 'pqc' | 'ai-sensitive' | 'ai-watch' | 'single-point' | 'sdk-only'`，颜色严格绑定现有 `--q-*` / `--ev-*` / `--grade-*` token。

#### 5. Demo 0 预览页（`web/src/pages/Demo.tsx`，路由 `#/:lang/demo`）
- **位置与布局**：居中单栏 `.page.wide`，分 4 个 `Panel` 区块：
  1. **Icon 全家福**：按「赛道 / 密码学与风险 / 工具与文档 / 操作」4 组网格陈列所有图标与名称。
  2. **4 个微图形组件展示**：展示 `GradeBadge`（A–E + 未评分）、`RiskMicroBars`（多组高低分对比）、`EvidenceTicks`（1–4 格 + `sdk_only` 对比）、`RiskTag`（全部 7 种状态）。
  3. **真实数据模拟表格行**：实时读取 `summary.json`，渲染 6 个真实项目（如 `ethereum`、`arbitrum`、`metamask`、`aave-v3`、`railgun`、`okx`）的新版表格行样式，检验信息密度与对齐。
  4. **明暗主题与中英文快捷自检提示**。

---

### 二、验收标准

- [ ] **顶栏结构准确**：左有 `crypto-cbom` + `by GCC`，中间为 6 平铺直链 + 3 下拉菜单，右为现有工具栏；中英文下 1280px / 1440px 均不换行错位，≤860px 可横向平滑滚动。
- [ ] **下拉菜单与图标一致**：3 个下拉面板内所有子项均配有统一细线图标与简洁说明，点击跳转正确且激活态高亮准确。
- [ ] **旧路由零破坏**：原有路由（如 `#/zh/type/L1`、`#/zh/single-points`、`#/zh/glossary`）仍可正常访问。
- [ ] **微组件数据真实且清晰**：打开 `#/zh/demo` 和 `#/en/demo`，在暗色/亮色主题下 4 个微组件对比度清晰、Tooltip 正常弹出、`sdk_only` 与普通项目肉眼可区分。
- [ ] **构建与单测通过**：在 `web/` 下运行 `npm run build` 和 `npm run test:unit` 全部通过，无 TypeScript 报错。

### 三、交付停顿要求
完成上述内容后**停止执行，不要开始 Phase 1**。请回复：
1. 新增与修改的文件清单；
2. 预览路径（含 `#/zh/demo`）；
3. 列出 2–3 个需要我确认或微调的视觉/交互点（如顶栏间距、刻度条样式、图标风格），等我反馈后再进入 Phase 1。
