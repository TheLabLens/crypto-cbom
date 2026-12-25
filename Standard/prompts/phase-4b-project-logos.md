# Phase 4B 提示词：全站 247 个项目 Logo 抓取本地化与前端接入

> 在 Phase 1、2、3、4 合并完成后、Phase 5 收尾前（或之后任意时刻），将下方正文整体复制发送即可一键为全站所有项目接入 Logo。

---

请先阅读 `Standard/网页设计标准.md` 与 `web/src/components/Metrics.tsx`。

本阶段目标：**为全部 247 个项目批量准备本地化 Logo，封装统一的 `<ProjectLogo />` 组件，并将 Logo 自然、克制地接入全站所有出现项目名称的位置**（确保暗色/亮色主题下均清晰可见、零裂图、零外链依赖）。

---

### 一、Logo 资源本地化抓取（离线脚本，禁止前端运行时外链）

1. **编写一次性抓取脚本**（如 `pipelines/fetch_logos.py`）：
   - 读取 `web/public/data/project/*.json`（共 247 个项目，100% 均有 `github_org` 或 GitHub 仓库 owner，177 个有 `website_url`）。
   - **抓取优先级**：
     1. 若 `web/public/logos/<project_id>.*` 已存在则跳过（支持手动替换覆盖不被冲掉）；
     2. 优先拉取项目官方 GitHub 组织头像：`https://github.com/<org>.png?size=128`（`github_org` 优先，其次取首个 `repos[].url` 的 owner）；
     3. 若某项目抓取失败，兜底尝试官网 favicon（如 `https://www.google.com/s2/favicons?domain=<host>&sz=128`）；
     4. 统一缩放/保存为轻量静态文件至 `web/public/logos/<project_id>.png`（或 `.webp`，单张控制在 3–15 KB，总包体 ≤ 3 MB）。
   - **生成索引清单**：输出 `web/public/logos/manifest.json`（或直接在构建时生成 `web/src/lib/logos.ts` 映射表，记录 `project_id -> 文件路径`），让前端零 404 请求地判断某个项目是否有本地 Logo。
   - **人工抽查清单**：脚本结束时打印「缺失列表」与「非组织/个人账号 owner 列表」，方便后续人工微调个别 Logo。

---

### 二、统一前端组件 `<ProjectLogo />`（`web/src/components/ProjectLogo.tsx`）

**视觉严格参考 `https://pqtracker.xyz/chains/` 的 Logo 处理方式（极简纯圆、零滤镜失真、按场景区分边缘）：**

- **Props**：
  - `id: string`、`name: string`
  - `size?: 16 | 18 | 20 | 24 | 40`（默认 `20`）
  - `variant?: 'plain' | 'ring' | 'hero'`（默认 `'plain'`）
  - `className?: string`
- **形状、边缘与底色处理（完全对齐 PQ Tracker 实测样式，映射到本项目 CSS Token）**：
  1. **基础形态（`variant="plain"`，用于主表、首页榜单、看板芯片、搜索结果）**：
     - **纯圆形无额外外框**：直接作用在 `<img>` 上，`border-radius: 50%`、`object-fit: cover`、`padding: 0`、`border: 0`、`box-shadow: none`、`flex: none`、`vertical-align: middle`。
     - **底色衬托**：`background: var(--bg-raised)`（亮色模式下若页面底色与卡片相同可用 `var(--bg-sunken)`），让透明 PNG 自动落到柔和主题面板色上。
     - **零滤镜破坏**：**禁止**对 Logo 使用 `filter: invert()`、`grayscale`、`opacity` 或 `mix-blend-mode`，保留各项目原始品牌色。
     - **克制悬停**：悬停行或链接时，Logo 本身不做缩放/发光动画，仅文字链接变色或加下划线。
  2. **细环形态（`variant="ring"`，用于 `/compare` 对比列头、星图浮卡头部）**：
     - 在基础纯圆上增加极细外环：`box-shadow: 0 0 0 1px var(--line)`，增强卡片头部的轮廓边界。
  3. **详情页首屏徽章（`variant="hero"`，用于 `/project/:id` 首屏大标题旁）**：
     - 参照 PQ Tracker 详情页 `.profile-identity-mark .logo`：`width: 40px; height: 40px`（可响应 `clamp(36px, 4vw, 44px)`）、`border-radius: 50%`、`background: #fff`、`border: 1px solid var(--line-strong)`、`object-fit: contain`、`padding: 3px`，确保大尺寸纯黑/深色透明 Logo 在暗色模式下也像精致徽章般清晰可读。
  4. **优雅降级（Fallback，对齐 PQ Tracker `.logo.mono`）**：
     - 若 `manifest` 无记录或 `onError` 触发，渲染同尺寸纯圆首字母徽章：`border-radius: 50%; display: inline-grid; place-items: center; background: var(--bg-sunken); color: var(--text-2); font: 600 calc(var(--s) * 0.44) / 1 var(--font-sans);`，保证永不出现裂图。
  5. **性能与无障碍**：`loading="lazy"`、`decoding="async"`、`alt=""`、`aria-hidden="true"`（项目名就在旁边文字中，避免读屏重复）。

---

### 三、全站各页面接入位置、尺寸与间距规范

| 页面 / 组件 | 放置位置 | 尺寸与 `variant` | 间距与对齐细节 |
|---|---|---|---|
| **主界面 `/`** | 双风险卡 Top 5 榜单行首；底部 5 赛道 Bento 代表项目前；交互星图右侧点击浮卡头部 | 列表 `16px` (`plain`)<br>浮卡 `24px` (`ring`) | `inline-flex; align-items: center; gap: 6px` |
| **五大赛道页**<br>`/chains` `/wallets` `/bridges` `/defi` `/zk` | 表格首列「项目名称」文字左侧（勾选框 → 纯圆 Logo → 项目名） | `20px` (`plain`) | 与项目名 `gap: 6px–8px` 垂直居中；不撑高 `--row-h: 40px`；文字截断时 Logo `flex: none` 不压缩 |
| **项目详情页 `/project/:id`** | 首屏 Hero 摘要卡 H1 项目标题左侧；同行位置/关联项目条行首 | 首屏 `40px` (`hero`)<br>关联条 `16px` (`plain`) | 首屏采用白底细边圆章，与 H1 垂直居中 `gap: 12px` |
| **看板界面 `/board`** | 右侧项目诊断侧栏标题左侧；声明差异明细列表行首（全景极密小瓦片不强行塞图，避免视觉拥挤） | 诊断栏 `24px` (`ring`)<br>差异表 `18px` (`plain`) | 保持全景瓦片矩阵高密度不被撑爆 |
| **密码学详情页**<br>`/library/:purl` `/primitive/:algoId` | 「依赖/使用该项的项目清单」表格行首 | `18px` (`plain`) | 与赛道列表视觉完全一致 |
| **全局搜索 `⌘K` & 项目对比 `/compare`** | 搜索结果项目行首；对比页顶部列头项目名左侧；`ProjectPicker` 浮层行首 | 搜索 `18px` (`plain`)<br>对比列头 `24px` (`ring`) | 显著提升搜索与对比时的视觉辨识速度 |

---

### 四、验收标准

- [ ] **覆盖率核验**：`web/public/logos/` 成功本地化拉取绝大多数（目标 ≥ 95%）项目 Logo，且无外链图片请求（断网状态下所有 Logo 仍能正常加载）。
- [ ] **暗色/亮色双主题肉眼核验**：打开 `/chains`、`/`、`/project/ethereum`、`/compare` 与 `⌘K` 搜索，确认深色 Logo（如 Ethereum、Arbitrum、GitHub 黑色图标）在暗色模式下不会融进背景、浅色 Logo 在亮色模式下边界清晰。
- [ ] **零裂图与布局稳定**：随意模拟某张图片缺失，确认优雅降级为首字母头像且无布局抖动（CLS）。
- [ ] **构建与单测通过**：在 `web/` 下运行 `npm run build` 与 `npm run test:unit` 全部通过。
