# 首页星图 × 右侧风险卡联动交互：分阶段实施提示词

> **用途**：交给执行 Agent 按阶段落地首页星图与右侧风险卡片的强互动设计（点击右侧「量子风险」/「AI 数学风险」卡片 → 跨栏粗连线牵引 + 左侧星图镜头微推进与分层流动粗线 + 悬停原语单射线预览）。
> **协作方式**：严格按 Stage 1 → Stage 2 → Stage 3 → Stage 4 顺序执行。**每完成一个 Stage 后必须立即停止，运行验收命令并汇报改动摘要，等待人工/审阅 Agent 检查通过后再继续下一 Stage。**

---

## 快捷下发指令（可直接复制给执行 Agent）

- **启动 Stage 1**：
  > 请阅读 `web/HERO_ATLAS_INTERACTION_PLAN.zh-CN.md`，严格按照其中的**全局约束**和 **Stage 1** 要求实施代码改动。完成后运行 Stage 1 的验证命令并汇报改动文件和关键实现，不要提前开始 Stage 2。
- **启动 Stage 2**：
  > Stage 1 已审查通过。请继续阅读 `web/HERO_ATLAS_INTERACTION_PLAN.zh-CN.md`，执行 **Stage 2**，完成后运行验证命令并汇报，等待检查。
- **启动 Stage 3**：
  > Stage 2 已审查通过。请继续阅读 `web/HERO_ATLAS_INTERACTION_PLAN.zh-CN.md`，执行 **Stage 3**，完成后运行验证命令并汇报，等待检查。
- **启动 Stage 4**：
  > Stage 3 已审查通过。请继续阅读 `web/HERO_ATLAS_INTERACTION_PLAN.zh-CN.md`，执行 **Stage 4**，完成后运行全部验证命令并给出最终自检报告。

---

## 全局约束（所有 Stage 必须遵守）

1. **保护现有未提交修改**：工作区中 `Home.tsx`、`HeroAtlas.tsx`、`home.css`、`GraphCanvas.tsx`、`renderer.ts` 已有未提交的最新改动，请基于当前工作区内容增量修改，**禁止** `git checkout` / `git reset` 覆盖现有修改。
2. **不破坏其他页面**：`GraphRenderer` 与 `GraphCanvas` 同时被自由探索星图（`web/src/pages/Atlas.tsx`）、项目详情星图（`ProjectStars.tsx`、`ApplicationStars.tsx`）复用，新增参数必须向后兼容（全部可选，默认值保持原有行为）。
3. **双主题与双语**：所有新增样式必须同时适配深色主题与浅色主题（`[data-theme="light"]`），文案必须同时支持中/英文（`lang === 'zh'`）。
4. **性能与无障碍**：
   - 跨栏 SVG 连线的坐标跟随**禁止**在每帧调用 React `setState`，必须通过 `ref` 直接更新 SVG DOM 属性（`d`、`cx`、`cy`、`opacity`）。
   - 所有流动虚线与脉冲动画必须在 `@media (prefers-reduced-motion: reduce)` 下静止或关闭。
   - 卡片点击交互不得阻断卡片内部 `<a>` 链接（如「查看分析 →」、原语链接）的正常跳转和键盘访问。

---

## Stage 1：WebGL 渲染器与 `GraphCanvas` 底层能力扩展

### 目标
为 `GraphRenderer` 和 `GraphCanvas` 增加“可定制高亮粗线 + 背景星云边 + 节点集合聚焦 + 每帧坐标同步钩子”能力，不改变任何现有页面的默认表现。

### 涉及文件
- `web/src/graph/renderer.ts`
- `web/src/graph/GraphCanvas.tsx`

### 具体实现要求

1. **扩展高亮样式选项（`renderer.ts`）**：
   - 导出接口：
     ```ts
     export interface HighlightStyle {
       linewidth?: number
       opacity?: number
       color?: string
       dim?: number
       contextLinks?: Set<number>
     }
     ```
   - 扩展 `highlight(nodes: Set<number> | null, links: number[] = [], style?: HighlightStyle)`：
     - 保存当前 `highlightStyle`（`nodes === null` 或清空时重置为 `undefined`）。
     - 动态更新 `this.points` 材质的 `uDim` uniform：`style?.dim ?? 0.16`（清空时恢复 `0.16`）。
     - 在 `buildHighlightLines()` 中：
       - 如果 `style?.linewidth` 已指定，则**绕开 `denseOverview` 降级**，始终使用 `LineMaterial({ linewidth: style.linewidth, vertexColors: true, dashed: true, dashSize: 12, gapSize: 8, transparent: true, opacity: style.opacity ?? 0.92, worldUnits: false })`。
       - 如果 `style?.color` 已指定，所有高亮粗线统一使用该颜色（通过 `new THREE.Color(style.color)` 写入顶点色），否则保持边原有颜色 `l.color`。
     - 如果提供了 `style?.contextLinks`：
       - 更新底层 `this.lines` 的 `aColor` alpha（或在 `updateLinkAlpha()` 中兼容）：处于 `contextLinks` 中的边保留温和微亮（如 `Math.min(0.28, l.alpha * 1.8 + 0.06)`），非 `contextLinks` 的普通边压暗（如 `l.alpha * 0.12`）；当 `highlight(null)` 清空时恢复原始 `l.alpha`。
       - 注意：不要与 `layerActive` 逻辑冲突，清除高亮后必须完全还原每条边的原始 `l.alpha`。

2. **新增集合聚焦方法 `focusNodes`（`renderer.ts`）**：
   - 签名：`focusNodes(indices: number[], opts?: { maxZoomFactor?: number; minZoomFactor?: number; padding?: number })`
   - 逻辑：
     - 若 `indices.length === 0`，直接 `return`。
     - 计算整张图的基础适配缩放 `fitZoom = (Math.min(this.w, this.h) / 2 / fullRadius) * 0.9`（与 `fit()` 口径一致）。
     - 遍历 `indices`，用 `this.rotate(this.pos[i * 3], this.pos[i * 3 + 1], 1)` 计算包围盒 `[minX, maxX, minY, maxY]`。
     - 目标中心 `this.tx = (minX + maxX) / 2`，`this.ty = (minY + maxY) / 2`。
     - 根据包围盒宽高计算理想缩放 `rawZoom`，然后钳制在 `[fitZoom * (minZoomFactor ?? 1.15), fitZoom * (maxZoomFactor ?? 1.4)]` 之间（避免放大过头丢失外圈项目上下文）。
     - 设置 `this.tz = clampedZoom`，`this.vx = this.vy = 0`，`this.flying = true`，`this.invalidate()`。

3. **新增每帧同步钩子 `onFrame`（`renderer.ts` & `GraphCanvas.tsx`）**：
   - 在 `GraphRenderer` 上新增 `onFrame?: () => void`。
   - 在 `draw()` 渲染完成后调用 `this.onFrame?.()`。
   - 在 `GraphCanvas.tsx` 中：
     - 新增可选 prop `onFrame?: () => void`，通过 `handlers.current` 透传给 `renderer.onFrame`。
     - 在 `GraphHandle` 中暴露 `focusNodes: (indices: number[], opts?: { maxZoomFactor?: number; minZoomFactor?: number; padding?: number }) => void`。

### Stage 1 验收标准
- `cd web && npm run build && npm test` 全部通过，无 TypeScript 报错。
- 现有 `Atlas.tsx`、`Home.tsx` 在未传新参数时行为与视觉完全不变。
- **汇报后立即停止，等待审查。**

---

## Stage 2：状态提升、右侧风险卡联动与星图分层聚焦

### 目标
打通右侧「量子风险」「AI 数学风险」卡片与左侧 `HeroAtlas` 的双向状态联动，实现点击卡片触发星图微推进聚焦 + 分层流动粗线 + 悬停卡片内原语的邻域预览。

### 涉及文件
- `web/src/pages/Home.tsx`
- `web/src/pages/HeroAtlas.tsx`
- `web/src/pages/home.css`

### 具体实现要求

1. **统一状态类型与状态提升（`Home.tsx`）**：
   - 定义并导出 `export type HeroLens = 'all' | 'quantum' | 'ai-math' | 'single-points'`。
   - 在 `Home` 中维护：
     - `const [lens, setLens] = useState<HeroLens>('all')`
     - `const [hoverPrim, setHoverPrim] = useState<string | null>(null)`
   - 定义切换函数：`const toggleLens = (target: HeroLens) => setLens(cur => cur === target ? 'all' : target)`。

2. **右侧 `RiskSummary` 卡片可点击交互（`Home.tsx` & `home.css`）**：
   - `RiskSummary` 新增 props：`active: boolean`、`dimmed: boolean`、`onToggle: () => void`、`onHoverPrimitive?: (id: string | null) => void`、`cardRef?: RefObject<HTMLElement | null>`。
   - 点击卡片空白区域调用 `onToggle()`；卡片内部所有 `<a>` 链接点击时调用 `e.stopPropagation()`，确保「查看分析 →」和原语链接正常跳转。
   - 为键盘无障碍提供支持：卡片头部放置一个显式的小切换按钮（如未激活显示「聚焦星图」/「Focus atlas」，激活时显示「已聚焦 · 取消」/「Focused · Clear」，`aria-pressed={active}`），点击卡片任意非链接区域也可触发同一逻辑。
   - `PrimitiveLinks` 增加可选 prop `onHover?: (id: string | null) => void`，在每个原语 `<a>` 上绑定 `onMouseEnter` / `onMouseLeave` / `onFocus` / `onBlur`。
   - CSS（`home.css`）：
     - `.home-risk` 增加 `cursor: pointer; position: relative; transition: background .18s, opacity .18s;`。
     - 左侧用 `::before` 画一条 `3px` 竖向指示条：默认透明，hover 时半透明（`color-mix(in srgb, var(--tone) 45%, transparent)`），`[data-active="true"]` 时 100% 实心 `var(--tone)` 且卡片背景叠 `color-mix(in srgb, var(--tone) 8%, var(--bg-raised))`。
     - 当一张卡片激活时，另一张未激活卡片设 `data-dimmed="true"`（`opacity: .76`），hover 时恢复 `opacity: 1`。

3. **星图分层聚焦算法（`HeroAtlas.tsx`）**：
   - `HeroAtlas` 新增受控 props：
     ```ts
     lens: HeroLens
     onLensChange: (next: HeroLens) => void
     hoverPrim: string | null
     quantumAnchors: string[] // 来自 model.shor 的 id 列表（Top 4）
     mathAnchors: string[]    // 来自 model.watched.slice(0, 4) 的 id 列表
     onSelectionChange?: (hasSelection: boolean) => void
     ```
   - 左侧工具栏 `.home-switch` 同步升级为 4 项：
     - 中文：`['完整星图', '量子风险', 'AI 数学', '单点依赖']`
     - 英文：`['Full atlas', 'Quantum', 'AI math', 'Single points']`
     - 与右侧卡片共享 `lens` 状态，点击时清空 `selected` 和 `layer` 并调用 `onLensChange(...)`。
   - 实现纯函数 `buildRiskFocus(graph, idx, lens, hoverPrim, anchors, pal)`：
     - **当 `hoverPrim` 非空**（且 `selected === null`）：
       - 找到该原语在 `graph.meta` 中的索引 `pi`。
       - 用 `neighbourhood(graph, pi, () => true)` 找出邻域，按相邻节点 `weight` 降序取前 **35 条** 边作为 `fatLinks`，其余邻域边放进 `contextLinks`。
       - 主题色跟随当前 `lens === 'ai-math'` 用 `pal.ev.search`，否则用 `pal.q.vulnerable_shor`。
       - 返回 `shouldMoveCamera: false`（悬停预览不晃动镜头）。
     - **当 `lens === 'quantum'`**：
       - `primNodes` = 所有 `m.type === 'primitive' && m.extra === 'vulnerable_shor'`。
       - `anchorIndices` = 按 `quantumAnchors` 顺序查到的图节点索引。
       - 选取 `seedPrims` = `anchorIndices` 与权重前 6 的 `primNodes` 并集。
       - 收集所有与 `seedPrims` 相连的边（过滤掉指向 `family` 层的边或优先库/项目边），按另一端节点的 `meta.weight` 降序取前 **50 条** 作为 `fatLinks`，并将这些边的两端节点加入 `nodes`。
       - 所有与 `primNodes` 相连但未入选 `fatLinks` 的边放进 `contextLinks`。
       - 样式：`{ linewidth: 2.4, opacity: 0.92, color: pal.q.vulnerable_shor, dim: 0.08, contextLinks }`。
       - 返回 `shouldMoveCamera: true`，相机聚焦目标为 `primNodes`。
     - **当 `lens === 'ai-math'`**：
       - 使用 `watchedMathPrimitives(idx.summary)` 得到目标原语 ID 集合。
       - `primNodes` = 命中的原语节点索引；`anchorIndices` = 按 `mathAnchors` 顺序查到的索引。
       - 同上抽取前 **45 条** 高权重边作为 `fatLinks`，其余关联边放进 `contextLinks`。
       - 样式：`{ linewidth: 2.4, opacity: 0.92, color: pal.ev.search, dim: 0.08, contextLinks }`。
       - 返回 `shouldMoveCamera: true`，相机聚焦目标为 `primNodes`。
     - **当 `lens === 'single-points'`**：
       - 保留现有单点依赖库-项目边逻辑，按单点库的 `sp.n` 降序取前 **60 条** 作为 `fatLinks`，其余放进 `contextLinks`；样式 `{ linewidth: 2.0, opacity: 0.85, dim: 0.10, contextLinks }`。
   - **镜头过渡控制**：
     - 当 `lens` 从 `'all'` 变为 `'quantum'` / `'ai-math'`（且布局已完成 `progress >= 1`）时，调用 `canvas.current?.focusNodes(focus.cameraTargets, { maxZoomFactor: 1.38 })`。
     - 当 `lens` 回到 `'all'` 且 `selected === null` 时，调用 `canvas.current?.fit()` 复位全景。
   - **底部提示语 `.home-map-hint`**：根据当前 `lens` 与 `hoverPrim` 显示清晰的中文/英文状态文案（包含命中的原语数量与按 `Esc` 返回提示）。
   - **降级模式 `MapView` 兼容**：同步接入受控 `lens` 与 `'ai-math'` 分支，确保无 WebGL 时右侧点击依然能高亮对应子图。

### Stage 2 验收标准
- `cd web && npm run build && npm test` 全部通过。
- 点击右侧「量子风险」或「AI 数学风险」卡片：卡片高亮，左侧星图平滑微推进并出现醒目的橙红/紫色流动粗线，非焦点节点明显压暗；再次点击或按 `Esc` 恢复全景。
- 点击卡片里的「查看分析 →」和原语链接仍正常跳转，不误触取消。
- 悬停卡片底部原语时，左侧星图实时高亮该原语邻域且镜头不抖动。
- **汇报后立即停止，等待审查。**

---

## Stage 3：跨栏粗连线覆盖层（`HeroBridge`）与视觉打磨

### 目标
在 `.home-hero` 上构建跨栏 SVG 粗连线层，让激活的右侧风险卡与左侧星图的核心原语之间形成一条极具存在感、可随画布拖拽缩放实时跟随的“粗主干 + 分叉光束”连接。

### 涉及文件
- `web/src/pages/Home.tsx`
- `web/src/pages/HeroAtlas.tsx`
- `web/src/pages/home.css`
- （可选新建辅助组件 `web/src/pages/HeroBridge.tsx`，避免 `Home.tsx` 过长）

### 具体实现要求

1. **坐标桥接接口（零 React 重渲染）**：
   - 在 `Home.tsx` 中维护 `heroRef`、`quantumCardRef`、`mathCardRef`，以及一个回调注册器 ref：`bridgeUpdaterRef = useRef<(() => void) | null>(null)`。
   - `HeroAtlas` 暴露一个查询当前锚点屏幕坐标的方法（通过 ref 或回调 `registerAnchorQuery(fn)`）：
     - `StarView` 中：`fn()` 返回当前 `anchorIndices`（若 `hoverPrim` 激活则为 `[pi]`）经 `canvas.current.renderer.screenOf(i)` 换算加上 `stageRef.current.getBoundingClientRect()` 偏移后的视口坐标列表 `{ x, y, id, inBounds }[]`。
     - `MapView` 中：`fn()` 用 `points[i].x / y` 加 `stageRef` 偏移返回同样结构。
     - `GraphCanvas` 的 `onFrame` 触发时，直接调用 `bridgeUpdaterRef.current?.()`，同步刷新 SVG 路径，**不触发 React state 更新**。
   - 同时在 `HeroBridge` 内部监听 `ResizeObserver`（观察 `heroRef`）和 `window` scroll/resize，确保窗口缩放时连线实时对齐。

2. **SVG 粗连线视觉结构（`HeroBridge`）**：
   - 显示条件：宽屏（`!narrow`，即 `> 959px`）且 `!hasSelectedNode`（未打开 `NodeCard`）且 `(lens === 'quantum' || lens === 'ai-math' || hoverPrim !== null)`。
   - 挂载位置：`.home-hero` 内最后（`position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 2; overflow: visible;`）。
   - 几何绘制：
     - **起点 `(x0, y0)`**：对应激活卡片（或 `hoverPrim` 所属卡片）左缘中点相对于 `heroRect` 的坐标。
     - **分叉点 `(xm, ym)`**：`xm = x0 - 52`（位于左右分隔线左侧的过渡区），`ym = y0 * 0.8 + avgY * 0.2`（向目标集群质心轻微倾斜，更自然）。当只有 1 个目标（`hoverPrim` 单射线）时，直接从 `(x0, y0)` 拉一条更流畅的单三次贝塞尔曲线直达 `(tx, ty)`。
     - **图形层次**：
       1. **发光底轨**：主干与支线同路径，`stroke-width: 8`，`opacity: 0.16`，带轻度模糊滤镜（深色主题明显，浅色主题 `opacity: 0.12` 保持清爽）。
       2. **主干粗线**：`M x0 y0 L xm ym`，`stroke-width: 4`（`stroke-linecap: round`），实线高亮。
       3. **分叉支线**：`M xm ym C (xm - dx * 0.45) ym, (tx + dx * 0.35) ty, tx ty`，`stroke-width: 2.4`，`opacity: 0.88`；单原语射线时 `stroke-width: 3.5`。
       4. **流动光束层**：叠加在主干与支线上的高光虚线（`stroke-dasharray: 10 16`），用 CSS `@keyframes` 沿卡片→星图方向流动（`stroke-dashoffset` 递减），视觉上明确表达“由右侧风险卡指向左侧星图”。
       5. **端口与目标脉冲环**：
          - 卡片左缘 `(x0, y0)` 处画 `r = 5` 的端口圆点（外圈白/底色描边 + 内心主题色）。
          - 每个可见的星图目标 `(tx, ty)` 处画一个静态核心圈（`r = 6`）+ 一个外扩呼吸脉冲环（`r = 7 -> 18`，淡出动画）。
          - 若某个目标节点被用户拖出星图画布边界（`!inBounds`），隐藏或淡出该条支线与脉冲环，避免线条穿出画布外。

3. **响应式、浅色主题与无障碍打磨（`home.css`）**：
   - `@media (prefers-reduced-motion: reduce)`：停止流动光束与脉冲环动画，保留静态粗连线。
   - 窄屏（`<= 959px`）：隐藏 `.home-bridge`；在激活态的 `.home-risk[data-active="true"]` 底部增加 `3px` 主题色高亮底边，给下方星图提供明确的视觉指向。
   - 浅色主题（`[data-theme="light"]`）：调整粗连线发光透明度与背景遮罩，确保在白色卡片和浅灰画布上清晰但不刺眼。

### Stage 3 验收标准
- `cd web && npm run build && npm test` 全部通过。
- 宽屏下点击「量子风险」/「AI 数学风险」卡片，右侧卡片左缘立刻拉出醒目的橙红/紫色粗连线并分叉连接到星图中的核心原语。
- 拖拽、滚轮缩放星图时，跨栏粗连线的终点丝滑跟随原语节点移动，无明显延迟或卡顿。
- 悬停右侧卡片底部单个原语时，连线瞬间收束为单条粗射线直指该原语；移开鼠标后平滑恢复分叉。
- 点击星图内任意节点打开 `NodeCard` 时，跨栏连线自动隐藏不悬空。
- 切换深色/浅色主题、缩小至窄屏（`<= 959px`）均无错位或遮挡。
- **汇报后立即停止，等待审查。**

---

## Stage 4（收尾同步）：自由探索星图一致性增强与全量验证

### 目标
让自由探索星图（`Atlas.tsx`）的 `quantum_shor` / `ai_math_watch` 镜头与首页保持同样清晰的视觉表现，并打通首页聚焦态到全屏星图的深链跳转。

### 涉及文件
- `web/src/pages/Atlas.tsx`
- `web/src/pages/HeroAtlas.tsx`

### 具体实现要求

1. **增强 `Atlas.tsx` 中的 `quantum_shor` 与 `ai_math_watch` 镜头**：
   - 现状问题：`summary.json` 中这两个 lens 仅列出 `algorithm` 节点（47 / 22 个），`Atlas.tsx` 只收集 `set` 内部的边，导致连线为空。
   - 改进：在 `Atlas.tsx` 的高亮 `useEffect` 中，当 `lens === 'quantum_shor'` 或 `lens === 'ai_math_watch'` 时：
     - 从 `set` 中的原语向外扩展 1 跳（按 `visible(li)` 过滤，取权重最高的 Top 60 条连向库/项目的边作为粗流动线，其余连向原语的可见边作为 `contextLinks`），同时调用 `r.highlight(expandedNodes, fatLinks, { linewidth: 2.2, opacity: 0.9, color: ..., dim: 0.10, contextLinks })`。
     - 可选：在切换这两个镜头时调用 `canvas.current?.focusNodes([...set], { maxZoomFactor: 1.3 })`。

2. **首页「全屏星图」深链带入当前视角（`HeroAtlas.tsx`）**：
   - 当首页处于某个聚焦视角时，「全屏星图」按钮链接自动附带对应的 `lens` 查询参数：
     - `quantum` → `href(lang, 'atlas', '', { lens: 'quantum_shor' })`
     - `ai-math` → `href(lang, 'atlas', '', { lens: 'ai_math_watch' })`
     - `single-points` → `href(lang, 'atlas', '', { lens: 'single_point_libs' })`
     - `all` → `href(lang, 'atlas')`

3. **全量验证**：
   - 运行 `cd web && npm run build && npm test`。
   - 检查 `git diff --stat`，确认无多余调试日志或无关文件改动。
   - 输出完整的 4 阶段改动总结与验证结果，供最终审阅。
