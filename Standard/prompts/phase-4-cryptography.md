# Phase 4 提示词：密码学模块重构（Demo 4：`/libraries` + `/primitives` 及两个详情页）

> 在 Phase 3 验收通过后，将下方正文整体复制发送即可启动 Phase 4。

---

请先阅读 `Standard/网页设计标准.md` 中「密码学（密码学库 + 密码学原语）」部分，以及现有 `web/src/pages/Libraries.tsx`、`web/src/pages/Library.tsx`、`web/src/pages/SinglePoints.tsx`、`web/src/pages/Primitives.tsx`、`web/src/pages/Primitive.tsx`。

本阶段只执行 **Phase 4（Demo 4）**：将原有的「单点依赖」无缝融入「密码学库」，并统一升级 `/libraries`、`/library/:purl`、`/primitives`、`/primitive/:algoId` 四个页面的信息层次与交互。**不要修改看板、工具页或文档页。**

---

### 一、各页面组件位置与设置方式

#### 1. 密码学库列表页（`web/src/pages/Libraries.tsx`，路由 `/libraries`）
- **页头**：`IconLibrary` + 标题「密码学库」+ 副标题说明（涵盖开源加密库及其单点供应链影响）。
- **顶部核心区 · 「单点依赖高危库警报带」（融合原 `/single-points`）**：
  - 位置：页头正下方，使用 `Panel`（左侧细警示色边条）呈现。
  - 内容：展示全网被最多项目**唯一依赖（`alone`）**的 Top 5–6 单点加密库卡片条（每卡显示：库短名 + 生态标签 + `被 N 个项目唯一依赖` + 点击直达 `/library/:purl`），右侧提供快捷按钮「筛选全部单点库」（切换下表进入 `onlySinglePoints = true` 并支持 `?single=true` URL 参数）。
- **筛选控制栏**：
  - 关键词搜索框（搜库名、PURL 或实现的原语）
  - 生态 Pills / 下拉：`全部` / `golang` / `cargo` / `npm` / `solidity` / `pypi` / `cpp` / `maven` / `cocoapods`
  - 两个清晰 Switch 开关：`仅看生产使用`（默认开启） + `仅看单点依赖库`（支持 URL `?single=true` 联动）
  - 导出 CSV 按钮
- **主表（复用 `DataTable`，严格 5–6 列）**：
  1. `库名称 + 生态徽章`（使用 `libName(id)` 清晰展示，小字保留完整包路径）
  2. `单点标记`（命中 `single_points` 或 `alone > 0` 时显示 `RiskTag(variant="single-point")`：`被 N 个项目唯一依赖`）
  3. `生产使用项目数`（带 `MiniBar` 视觉条，支持排序）
  4. `非生产使用数`（等宽数字，默认次要弱化色）
  5. `实现的密码学原语`（最多 3–4 个原语 Pill + `+N`，附量子风险色点）
- **旧路由兼容**：访问 `#/:lang/single-points` 时自动重定向至 `#/:lang/libraries?single=true`（保留向后兼容）。

#### 2. 库详情页（`web/src/pages/Library.tsx`，路由 `/library/:purl`）
- **顶部面包屑**：`← 返回密码学库`。
- **首屏摘要卡**：
  - 左侧：库名（H1）、完整 PURL（等宽可复制）、生态徽章、上游仓库外链、`在星图中定位`（`/atlas?focus=library:<purl>`）、`提交纠错`。
  - 右侧：3 个紧凑数字卡（`生产依赖项目数` / `作为唯一单点依赖的项目数` / `实现原语数`）。
- **区块 01 · 实现的密码学原语**：卡片或紧凑表，展示原语名、算法族、`RiskTag`（量子/AI 数学状态），点击直达 `/primitive/:algoId`。
- **区块 02 · 依赖该库的项目清单**：
  - 支持筛选 `全部` / `仅看将其作为单点依赖的项目` / 按赛道过滤。
  - 每行展示：`项目名` | `赛道` | `GradeBadge` | `检出版本号（来自 lib-versions.json）` | `单点标记（alone）` | `生产/非生产`。

#### 3. 密码学原语列表页（`web/src/pages/Primitives.tsx`，路由 `/primitives`）
- **页头**：`IconPrimitive` + 标题「密码学原语」+ 副标题说明。
- **顶部可视化区 · 算法族分布交互柱图**：
  - 保留并优化现有 ECharts 堆叠横向柱图（按算法族统计原语数量，按量子安全着色），点击任意算法族柱子直接筛选下方表格，并提供「清除算法族筛选」快捷按钮。
- **筛选控制栏**：
  - 关键词搜索框（原语名、算法族、数学假设）
  - 量子安全性筛选 Pills：`全部` / `Shor 可破` / `Grover 减半` / `抗量子`
  - AI 数学关注筛选 Switch / Pill：`仅看 AI 数学关注`
- **主表（复用 `DataTable`，6 列）**：
  1. `原语名称`（主名 + 可选参数 `params`）
  2. `算法族 & 类型`（`family` / `primitive`）
  3. `量子安全性`（`RiskTag`：`Shor 可破` / `Grover 减半` / `抗量子` / `未知`）
  4. `AI 数学关注度`（`RiskTag`：`参数敏感` / `前沿观察` / `保守基线` / `—`）
  5. `数学困难假设`（`assumption`，单行截断 + 悬停看完整文本）
  6. `在用项目数 / 实现库数`（支持排序）

#### 4. 原语详情页（`web/src/pages/Primitive.tsx`，路由 `/primitive/:algoId`）
- **顶部面包屑**：`← 返回密码学原语`。
- **首屏核心结论卡**：
  - 原语名（H1）、算法族/类型、参数（`params`）、数学困难假设（`assumption`）、量子与 AI 数学 `RiskTag`、参考标准/文献链接（`ref`）、`在星图中定位`（`/atlas?focus=primitive:<algoId>`）。
  - **替换与迁移建议块**（若有替换路径，高亮展示替代原语/PQC 方向，并附术语解释链接）。
- **区块 01 · 使用该原语的项目（按赛道分组或可按赛道筛选）**：
  - 顶部按赛道统计数量 Pills（`L1` / `L2` / `钱包` / `跨链桥` / `DeFi` / `ZK` / `其他`），列表展示项目名、`GradeBadge`、`EvidenceTicks`，点击进 `/project/:id`。
- **区块 02 · 实现该原语的开源加密库**：
  - 列表展示库名、生态、生产项目数、单点标记，点击进 `/library/:purl`。

---

### 二、验收标准

- [ ] **单点依赖融合顺畅**：`/libraries` 顶部单点警报带一眼可见，点击筛选或访问旧链接 `/single-points` 均能正确过滤出单点库。
- [ ] **原语筛选闭环**：`/primitives` 点击算法族柱图、量子筛选、AI 数学筛选可组合生效，清空筛选方便。
- [ ] **两个详情页信息闭环**：任意库与原语详情页之间可双向互跳，且能准确跳往具体项目详情页与证据星图定位。
- [ ] **双语与双主题**：中英文切换与明暗主题下柱图、徽章、表格无错位或文字截断异常。
- [ ] **构建与单测通过**：`npm run build` 与 `npm run test:unit` 全部通过。

### 三、交付停顿要求
完成 Phase 4 后**停止执行，不要开始 Phase 5**。请汇报：
1. 改动的文件与 4 个页面的预览路径（含代表库与原语 URL）；
2. 列出 2–3 个需要我确认的细节（如单点警报条展示数量、原语详情页项目分组方式），等我确认后再进入 Phase 5。
