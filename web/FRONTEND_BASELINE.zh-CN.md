# crypto-cbom 前端界面与跳转基线
## Phase 6 · 当前基线

页面入口以 [路由注册表](src/routes.ts)、[路由解析](src/router.ts)、[布局](src/App.tsx) 和 [导航与搜索](src/nav.ts) 为准。所有站内路径前加 `#/:lang`，语言取 `zh` 或 `en`。例如 `#/zh/board?view=grade&closed=1`。项目有 30 个注册页面标识，其中 `single-points` 只办理兼容跳转。首页单独处理。

### 侧栏、顶栏和全局搜索

桌面端从 960px 起显示 [分组侧栏](src/components/Sidebar.tsx)。品牌回到主界面，左上角切换语言和主题，底部提供 GCC 官网、[X（@TheLabLens）](https://x.com/TheLabLens)、GitHub、下载和 NOTICE。点击折叠按钮或按 `[` 可在 228px 和 58px 之间切换。浏览器本地保存侧栏状态（`cbom.sidebarCollapsed`）及最近浏览的三个项目 ID（`cbom.recent`）。

[顶栏](src/components/Header.tsx) 高 52px，桌面端显示面包屑、搜索和通俗／专业开关。窄屏从左上角打开导航抽屉，选中链接、点击遮罩或按 Esc 关闭。语言和主题移至顶栏，模式开关移至抽屉。项目报告在 1320px 及以上显示 200px 右侧目录，其他宽度显示横向锚点条。

⌘K、Ctrl+K 及输入框外的 / 打开全局搜索。默认的 17 个页面快捷入口与下表一致。输入后还可找到旧版分析页、身份路径、术语表、导览及 Infra、CEX、Custody 分类。

| 位置 | 名称 | 路径与参数 |
|---|---|---|
| 概览 | 主界面 | `/`，实际 Hash 为 `#/zh` 或 `#/en` |
| 概览 | 看板 | `/board`，支持 `view`、`filter`、`closed`、`focus`、`tab` |
| 生态赛道 | 链 | `/chains?tab=L1`、`/chains?tab=L2`，默认 L1，兼容 `?type=L2` |
| 生态赛道 | 钱包、跨链桥、DeFi、ZK | `/wallets`、`/bridges`、`/defi`、`/zk` |
| 密码学 | 密码学库、密码学原语 | `/libraries`、`/primitives`，单点库筛选为 `/libraries?single=true` |
| 工具与展示 | 自由探索星图 | `/atlas`，可带 `lens` 或 `focus=project:ethereum` 等节点键 |
| 工具与展示 | 项目对比 | `/compare?ids=ethereum,bitcoin`，最多 4 项 |
| 工具与展示 | 原语矩阵 | `/matrix`，点击单元格打开项目报告 |
| 工具与展示 | 应用依赖 | `/applications`，使用本图的 `node`、`scope` |
| 工具与展示 | 证据流 | `/flow`，可切换表格并转到矩阵或星图 |
| 文档与数据 | 数据与 MCP | `/data`，支持 `?section=mcp`、`cli`、`tables`、`files` |
| 文档与数据 | 方法与术语 | `/method`，默认评分方法。其余 Tab 和词条见下文 |
| 文档与数据 | 提交线索 | `/contribute`，含 project、dependency、security、mapping 四类 GitHub 表单 |

五个工具页均保留顶栏并隐藏页脚。星图和矩阵占满可用视口，其他三页使用全宽文档滚动。数据与贡献页有相互链接并保留页脚。

### 报告、专题与兼容入口

| 用途 | 路径或行为 |
|---|---|
| 项目报告 | `/project/:id`。章节 `section` 可取 `explain`、`dims`、`purposes`、`topology`、`evidence`、`use-data`，依数据展示。旧值 `single` 定位到 topology，`repos` 和 `leads` 定位到 evidence |
| 库、原语档案 | `/library/:purl`、`/primitive/:id`。使用 [href](src/router.ts) 逐段编码含斜杠的标识 |
| 目录与分类 | `/directory`、`/type/:category`、`/projects`。旧分类详情保留独立入口，项目筛选支持 type、purpose、tag、grade、scope、code |
| 评分及专项 | `/scores?focus=:projectId`、`/quantum?type=:category`、`/ai-math`、`/onchain` |
| 透镜与身份路径 | `/lenses`、`/lens/:id`、`/for`、`/for/:audience` |
| 旧术语表 | `/glossary` → `/method?tab=glossary` |
| 旧词条 | `/glossary/:termId`、`/glossary?term=:termId`、`/method?term=:termId` → `/method?tab=glossary&term=:termId` |
| 旧导览 | `/guide` → `/method?tab=guide` |
| 旧单点库 | `/single-points` → `/libraries?single=true` |
| 旧目录和分类 | `/ecosystems` → `/directory`，`/ecosystem/:category` → `/type/:category` |
| 临时预览 | `/demo` 已移除。未知页面仍沿用首页兜底，不改写为新页面 |

### 状态与数据口径

- **看板**。按赛道 `view=type` 或风险等级 `view=grade` 分组。默认收起 CEX、Custody，`closed=1` 将它们单列在末尾。直接定位闭源项目会显示该区。筛选 `filter` 取 all、high、low、pqc、math、sdk，未显式指定 closed 时，sdk 会显示完整范围。全站统计保留全量分母，版图按可见范围计数。虚线仅对应实际 `sdk_only`，四格刻度显示声明、依赖、源码、链上的最高实证层级。无对应层级时留空。
- **诊断与分析**。`focus` 对应项目 ID，默认 ethereum。诊断使用 [统一指标组件](src/components/Metrics.tsx)，支持进入报告。专项 Tab 为 `math`、`shor`、`pqc`、`gap`。差异清单默认显示前 30 项，可展开或搜索。项目名定位诊断，库和原语名链接档案。
- **方法与术语**。`tab=method` 保留证据分级、评分公式、校准、覆盖统计、敏感性和常量。`tab=guide` 内嵌 Ethereum 五步导览。存在 term 时优先使用 glossary，桌面分栏，手机在选中行下展开。未知词条显示提示并清除 term。站内术语和复制链接统一使用 [termHref](src/router.ts)。
- **快照**。本地 2026-12-17 导出含 247 个项目，其中 CEX 7 个、Custody 2 个。全局搜索索引包含 888 个库和 135 个原语，即使关联项目数为零也能搜索。旧版方法数据缺少 source_repos 和 onchain_projects 时显示破折号。应用依赖的内置目录与导出快照独立，仅对当前索引中存在的项目展示报告入口。
- **回归**。在 web 目录运行 `npm run build` 和 `npm run test:unit`。用 `npm run preview -- --host 127.0.0.1 --port 5187` 提供构建产物，另行运行 `npm run test:e2e`。其他地址可设置 ATLAS_URL，已有 Chromium 时可设置 CHROMIUM_PATH。交互用例见 [Phase 5](e2e/phase5.spec.ts) 和 [应用依赖](e2e/applications.spec.ts)。

---

<details>
<summary>历史归档 · f7a3626 重构前基线，仅用于对照</summary>

基于 `f7a3626` 的 [Web 入口](index.html) 和 [App](src/App.tsx)。**全站共 28 个页面分支（首页 + 27 个注册 page），5 组菜单包含 23 个主菜单项。** 其中 `type` 有菜单快捷入口，`project / library / primitive / lens` 四个详情页不在菜单中。另有 8 条身份路径、3 种旧链接写法。没有登录、角色守卫或专用 403、404 页。

## 1. 页面层级树形图（路由与菜单结构）

路径中 `:lang` 取 `zh` 或 `en`。站点是公开的 Hash SPA。树按用户入口归类，路由实际扁平，详情与列表是同级页面。`同页` 表示沿用所在页面的路径，若有 query 则另标，`—` 表示不注册路由。方括号内为组件状态或控件值。`?` 后的键均在 Hash 内，可组合，具体写入规则见第 2、3 节。

- **S** 为普通 `shell`，含 Header、main、Footer。**W** 为 S 下的 `.page.wide`，**B** 为 S 下的 `.board-page`，**R** 为 S 下的 `.page.report`。
- **F** 为 `shell.full`，保留 Header，去掉 Footer。**G** 为两种外壳共享的控件。所有节点均公开，专业模式仅切换展示。
- 核对入口见 [路由清单](src/routes.ts)、[解析与生成](src/router.ts)、[菜单定义](src/nav.ts)、[实际导航栏](src/components/Header.tsx)、[中文标签](src/i18n/zh.ts) 和 [页面源码](src/pages/)。

### 全局与开始

```text
站点外壳 | #/:lang[/page[/id]][?query] | G/公开 | 解析语言、页面与参数，挂载公共导航
├─ 品牌与导航 | — | G/公开 | 品牌回首页，态势看板另有独立直链，五个分组各开下拉菜单
├─ 全局搜索弹窗 | 任意页 [searchOpen] | G/公开 | 搜页面、身份、项目、原语与库，选中后关闭并跳转
├─ 显示工具 | 任意页 | G/公开 | 切换中英文、通俗/专业、明暗主题
├─ 术语提示 | 任意含 Term 的正文 | G/公开 | 悬停或聚焦看短释，点击查完整术语
├─ 图表/表格切换与提示层 | 含 Chart 的同页 [chart/table] | G/公开 | 看数据与图形，保留各处显式配置的交互
├─ 下拉选项层 | 含 Select 的同页 | G/公开 | 用 Radix Portal 展示各页筛选选项
├─ 页脚 | 非全屏页 | S/公开 | 许可说明、NOTICE、GitHub、Releases、GCC
└─ 开始 | — | G/公开 | 汇集总览、看板、身份路径与学习入口
   ├─ 总览 | #/:lang | S/公开 | 搜索、身份索引、常用项目、评级与风险摘要、数据入口
   │  └─ 首页星图 HeroAtlas | 同页 | S/公开 | 空闲时加载装饰图，减少动态效果时不挂载
   ├─ 态势看板 | #/:lang/board | B/公开 | 汇总版图、项目诊断、机构比较、依赖与差异
   │  ├─ 版图筛选 | 同页 ?filter=:filterId | B/公开 | 高亮符合条件的项目，保留其他瓦片
   │  ├─ 按机构赛道 | 同页 ?view=type | B/公开 | 默认按类型分组并链接类型页
   │  ├─ 按风险等级 | 同页 ?view=grade | B/公开 | 按等级重排项目
   │  ├─ 项目诊断侧栏 | 同页 ?focus=:projectId | B/公开 | 查看选中项目摘要，进入完整报告
   │  ├─ 数学敏感 Tab | 同页 ?tab=math | B/公开 | 默认展示关注原语
   │  ├─ Shor 替代 Tab | 同页 ?tab=shor | B/公开 | 展示相关原语与覆盖项目
   │  ├─ 抗量子先行 Tab | 同页 ?tab=pqc | B/公开 | 选择项目回看诊断
   │  ├─ 评级与 SDK 说明 | 同页 [details] | B/公开 | 解释评级与虚线框
   │  ├─ 风险合成说明 | 同页 [details] | B/公开 | 解释评分口径
   │  └─ 声明差异明细 | 同页 [details] | B/公开 | 搜索、展开前 30 条以外的结果、高亮或打开报告
   ├─ 按身份入门 | #/:lang/for | S/公开 | 列出八类身份及各自前两步，首页复用此表
   │  ├─ 完全不懂技术的人 | #/:lang/for/newcomer | S/公开 | 学习阅读项目报告
   │  ├─ 交易所与托管机构 | #/:lang/for/exchange | S/公开 | 对照交易所和托管项目
   │  ├─ 基金会与生态团队 | #/:lang/for/foundation | S/公开 | 查看公链和二层生态
   │  ├─ 安全研究员与审计人员 | #/:lang/for/researcher | S/公开 | 查依赖、声明差异和链上记录
   │  ├─ 协议工程师 | #/:lang/for/engineer | S/公开 | 查原语与证据矩阵
   │  ├─ 抗量子迁移评估 | #/:lang/for/pq | S/公开 | 查看迁移相关页面
   │  ├─ 线索贡献者 | #/:lang/for/contributor | S/公开 | 定位对象并跟踪线索
   │  └─ MCP 与工具用户 | #/:lang/for/tools | S/公开 | 定位配置、档案数据和发布文件
   ├─ 新手导览 | #/:lang/guide | W/公开 | 用 Ethereum 的真实报告组件逐步演示
   │  ├─ 先看等级 | 同页 [grade] | W/公开 | 默认展示报告等级
   │  ├─ 读四段解释 | 同页 [explain] | W/公开 | 查看解释和正文链接
   │  ├─ 看风险条 | 同页 [dims] | W/公开 | 展示维度与因素
   │  ├─ 看各部分用了什么 | 同页 [purposes] | W/公开 | 按用途导航到原语
   │  └─ 看单点依赖 | 同页 [single] | W/公开 | 查看库关系并进入完整报告
   └─ 术语表 | #/:lang/glossary | S/公开 | 分主题检索双语术语
      └─ 词条详情 | 同页 ?term=:termId | S/公开 | 桌面分栏、手机行下展开，支持复制链接和关联跳转
```

### 目录与详情

```text
目录 | — | G/公开 | 提供五个主入口和机构类型快捷区
├─ 二维目录 | #/:lang/directory | W/公开 | 从类型表或类型 × 用途热力图下钻
├─ 机构类型（快捷区） | #/:lang/type/:category | S/公开 | 展示组内评级、项目、单点库与常用原语
│  └─ 对比浮条 | 同页 [CompareBar] | S/公开 | 维护当前类型的勾选并发起对比
├─ 项目 | #/:lang/projects | W/公开 | 搜索、筛选、排序、勾选和导出
│  ├─ 对比浮条 | 同页 [CompareBar] | W/公开 | 维护列表勾选并发起对比
│  └─ 项目报告（隐藏） | #/:lang/project/:projectId | R/公开 | 汇总档案、同行位置、证据、数据与反馈
│     ├─ 提交线索菜单 | 同页 [LeadMenu] | R/公开 | 打开三种预填表单或站内说明
│     ├─ 报告说明 | 同页 ?section=explain | R/公开 | 阅读分段解释与实体链接
│     ├─ 下一步 | 同页 ?section=next | R/公开 | 展示改进、核查建议及相应入口
│     ├─ 风险维度 | 同页 ?section=dims | R/公开 | 有 score 且非 unscored 时展示
│     ├─ 按用途看原语 | 同页 ?section=purposes | R/公开 | 按仓库用途列出原语
│     ├─ 单点依赖 | 同页 ?section=single | R/公开 | 从桑基图或表格查看库
│     ├─ 项目拓扑折叠面板 | 同页 [topology] | R/公开 | 本地切换非生产数据、悬浮提示与路径高亮
│     ├─ 证据折叠面板 | 同页 ?section=evidence | R/公开 | 展开后显示统计和三个 Tab
│     │  ├─ 原语与证据 | 同页 [prims] | R/公开 | 默认按算法族归组
│     │  │  └─ 单原语证据折叠项 | 同页 [algoId] | R/公开 | 查看声明、组件、代码与链上证据
│     │  ├─ 仓库与部署 | 同页 [sources] | R/公开 | 查看链上目标与来源
│     │  │  └─ 入口发现明细 | 同页 [details] | R/公开 | 有 entry_findings 才显示文件、行与可达性
│     │  └─ 全部声明 | 同页 [claims] | R/公开 | 展示声明、原文与证据链接
│     ├─ 仓库 | 同页 ?section=repos | R/公开 | 列出仓库与扫描状态
│     ├─ 安全线索 | 同页 ?section=leads | R/公开 | 存在线索时列出参考来源
│     ├─ 使用数据 | 同页 ?section=use-data | R/公开 | 提供 JSON、CycloneDX、CSV 与 MCP
│     └─ 提交线索区 | 同页 ?section=lead | R/公开 | 重复提供三种表单与说明入口
├─ 项目对比 | #/:lang/compare?ids=:id1,:id2,… | W/公开 | 并排查看 2–4 个项目，缺少参数时可选项目
│  └─ 添加项目浮层 | 同页 [ProjectPicker] | W/公开 | 搜索添加，禁用已选项，满四项禁用入口
├─ 加密库 | #/:lang/libraries | W/公开 | 按关键词、生态和生产使用情况筛选
│  └─ 库档案（隐藏） | #/:lang/library/:purl | S/公开 | 查看实现原语、依赖方、版本与反馈入口
└─ 密码学原语 | #/:lang/primitives | W/公开 | 按算法族浏览有项目使用的原语
   └─ 原语档案（隐藏） | #/:lang/primitive/:algoId | S/公开 | 查看属性、引用、使用项目和实现库
```

机构快捷区按 [TYPES](src/nav.ts) 固定生成 `L1 / L2 / Bridge / DeFi / CEX / Wallet / Custody / Infra / ZK / Privacy / Other`，大小写敏感，共用一个模板。报告的 [SectionNav](src/components/SectionNav.tsx) 只滚动到可见章节，拓扑不在导航编号内。

### 风险、探索、数据与参与

```text
风险 | — | G/公开 | 从评分、专项视图或透镜进入档案
├─ 评分总览 | #/:lang/scores | W/公开 | 展示散点、参考案例及各类型等级分布
│  └─ 定位项目浮层 | 同页 ?focus=:projectId | W/公开 | ProjectPicker 选中项目，命中散点时显示提示
├─ 单点依赖 | #/:lang/single-points | W/公开 | 按项目数等字段排列单点库并导出
├─ 量子风险 | #/:lang/quantum | S/公开 | 按类型查分布、迁移清单和项目排行
├─ AI 数学风险 | #/:lang/ai-math | S/公开 | 浏览关注原语、标签和项目排行
│  └─ 研究来源 | 同页 [details] | S/公开 | 展开 MathResearch
│     └─ 主题子折叠项 | 同页 [details × 最多 8] | S/公开 | 按当前透镜命中显示主题与原始资料
└─ 分析透镜 | #/:lang/lenses | S/公开 | 列出透镜，默认展示第一项命中
   └─ 指定透镜（隐藏） | #/:lang/lens/:lensId | S/公开 | 复用 LensWorkspace，展开对应命中列表

探索 | — | G/公开 | 从全局图、矩阵、证据流、应用及部署查看关系
├─ 证据星图 | #/:lang/atlas | F/公开 | 交互查看算法族、原语、库、项目四层关系
│  ├─ 筛选面板 | 同页 [panel] | F/公开 | 按证据、类型、透镜与非生产依赖筛选，≤860px 初始折叠
│  ├─ 图例、缩放提示与节点浮层 | 同页 [legend/hover] | F/公开 | 高亮图层并预览未选中节点
│  └─ 节点抽屉 | 同页 ?focus={kind}:{id} 或点选 | F/公开 | 聚焦、打开档案或按组切换邻居
├─ 原语矩阵 | #/:lang/matrix | F/公开 | 本地搜索、筛类型、排序、切换非生产证据
│  └─ 单元格提示 | 同页 [tip] | F/公开 | 按光标坐标显示项目、原语及证据
├─ 证据流 | #/:lang/flow | W/公开 | 以桑基图或表格查看分类、证据和算法族
├─ 应用依赖 | #/:lang/applications | S/公开 | 浏览 Ethereum 主网 Aave V3 的两套独立视图
│  ├─ 项目与密码库 Tab | 同页 [code=true] | S/公开 | 默认显示 ProjectStars，支持 node、scope 深链
│  │  ├─ 节点侧栏 | 同页 [root/search] | S/公开 | 搜图内节点、Core 储备与图外项目，查看邻居和档案
│  │  ├─ 节点提示 | 同页 [hover] | S/公开 | 显示悬停名称并高亮关系
│  │  ├─ 版本与清单 | 同页 [proof] | S/公开 | 在仓库与库之间按需加载 Manifest 明细
│  │  ├─ 通过仓库反查项目 | 同页 [details] | S/公开 | 从原语或库回到项目
│  │  └─ 同一储备关联 | 同页 [details] | S/公开 | 切换共享该资产的关联方
│  ├─ 跨市场资产 Tab | 同页 [shared] | S/公开 | 聚合跨市场重复资产
│  ├─ 全部储备 Tab | 同页 [all] | S/公开 | 查看各市场全部储备
│  ├─ Core 资产归属 Tab | 同页 [projects] | S/公开 | 按项目和机构分组
│  ├─ Core 共享价格源 Tab | 同页 [prices] | S/公开 | 按共享一级价格源分组
│  ├─ 上述四图共用侧栏 | 同页 [selected/hover] | S/公开 | 预览、锁定、返回全图或下钻到具体市场
│  └─ 储备与价格路径 | 同页 [market/selected/query] | S/公开 | 下方独立区域，含检索、关联资产、证据与市场合约
│     ├─ Core Tab | 同页 [core] | S/公开 | 默认市场，展示归属、价格服务与可用的深层样例
│     ├─ EtherFi Tab | 同页 [etherfi] | S/公开 | 查看 EtherFi 储备、价格源和合约
│     ├─ Horizon Tab | 同页 [horizon] | S/公开 | 查看 Horizon 储备、价格源和合约
│     └─ Lido Tab | 同页 [lido] | S/公开 | 查看 Lido 储备、价格源和合约
└─ 链上部署 | #/:lang/onchain | S/公开 | 按链筛目标，查看规则统计并进入项目

数据与参与 | — | G/公开 | 获取数据、反馈与理解口径
├─ 数据与 MCP | #/:lang/data | S/公开 | 提供数据库入口及四个定位章节
│  ├─ MCP | 同页 ?section=mcp | S/公开 | 安装、工具与 Claude Desktop、Claude Code、Cursor 配置
│  ├─ CLI | 同页 ?section=cli | S/公开 | 复制命令示例
│  ├─ 数据表 | 同页 ?section=tables | S/公开 | 查表名与关键字段
│  └─ 站点文件 | 同页 ?section=files | S/公开 | 打开静态数据文件
├─ 提交线索 | #/:lang/contribute | S/公开 | 查看线索类型、审核步骤、许可与跟踪入口
│  ├─ 新项目或新仓库 | 同页 [project] | S/公开 | 提交收录建议
│  ├─ 开源依赖线索 | 同页 [dependency] | S/公开 | 提交依赖记录
│  ├─ 公开安全线索 | 同页 [security] | S/公开 | 提交公开资料
│  └─ 映射纠错 | 同页 [mapping] | S/公开 | 提交映射修正
└─ 方法与基准 | #/:lang/method | S/公开 | 解释证据、评分、基准、覆盖与限制
   ├─ 常量敏感性 | 同页 [sensitivity] | S/公开 | 展开预置对照表
   └─ 全部常量 | 同页 [constants] | S/公开 | 展开当前评分配置

兼容与兜底 | — | G/公开 | 无独立菜单项
├─ 旧生态列表 | #/:lang/ecosystems[/id] | S→W/公开 | 替换为 directory，保留可选 id
├─ 旧生态详情 | #/:lang/ecosystem/:category | S/公开 | 替换为 type/:category
├─ 旧术语详情 | #/:lang/glossary/:termId | S/公开 | 替换为 glossary?term=:termId
├─ 未注册页面 | #/:lang/:unknown | S/公开 | 保留已带语言前缀的地址并渲染 Home
└─ 加载或数据失败 | 当前地址 | G/公开 | Suspense、Loading 或页内 Notice，无错误路由
```

- [透镜](../queries/lenses/) 当前为 `ai_math_watch`、`claim_vs_code_gap`、`quantum_shor`、`single_point_libs`。首项取导出顺序。[研究来源](src/pages/MathResearch.tsx) 最多显示模格学习、模格签名、NTRU、同态加密、配对群、配对协议、曲线子群、素域多项式八组，未命中则省略。
- [Chart](src/components/Chart.tsx) 的图表/表格为本地分段控件，分别用于总览、评分和方法页等级分布，导览和报告单点图，以及目录热力图、评分散点、原语族、量子分布、AI 分类、证据流、链上规则、方法基准。有数据且能生成表格时显示。目录热力图、评分散点、方法基准在初始宽度 ≤600px 时优先表格。图上的点击逻辑不会自动复制给表格。
- [ComparisonGrid](src/components/ComparisonGrid.tsx) 在提交线索页 ≤859px 时将四列改为四个 Tab，默认第一项。项目对比同宽度仍横向滚动。看板诊断和应用侧栏为页内区域，独立模态框是全局搜索，星图详情为非模态抽屉。

## 2. 跨页跳转与流转逻辑

### 入口、兼容与异常

```mermaid
flowchart TD
  A["访问站点或更改 Hash"] --> B["公开入口，无登录或鉴权重定向"]
  B --> C{"有标准语言前缀？"}
  C -->|否| D["replace 补语言，保留 page 和 id，丢弃 query"]
  D --> E{"匹配页面"}
  C -->|是| E
  E -->|空或未知| H["Home，保留当前 Hash"]
  E -->|"login / 403 / 404 均未注册"| H
  E -->|"ecosystems / ecosystem"| R["replace 到 directory / type"]
  E -->|"glossary 带路径 id"| T["replace 到 glossary 加 term"]
  E -->|已注册| P["挂载对应页面"]
  R --> P
  T --> P
  P -->|非法身份| F["replace 回 for 索引"]
  P -->|未知透镜| L["提示并显示第一项，保留地址"]
  P -->|有效数据| V["正常视图或空结果"]
  P -->|必需数据加载失败| X["本页错误提示，无独立 HTTP 错误页"]
  P -->|可选数据缺失| Y["局部提示、降级或占位"]
```

### 查找、比较、溯源与反馈

```mermaid
flowchart TD
  Nav["导航栏"] --> Home["总览"]
  Nav --> Board["态势看板"]
  Home --> Paths["身份路径 / 导览"]
  Home --> Search["全局搜索"]
  Home --> Risk["评分、量子、单点依赖"]
  Board --> Risk
  Board --> Dir["二维目录"]
  Board --> AIm["AI 数学风险"]
  Board --> Lens["透镜列表 / 指定透镜"]
  Dir -->|类型行| Type["机构类型"]
  Dir -->|热力格| List["筛选项目"]
  Type -->|类型过滤| List
  Type -->|勾选| Compare["项目对比"]
  List -->|勾选| Compare
  List -->|项目行| P["项目报告"]
  Paths --> P
  Board -->|诊断或差异报告| P
  Compare <-->|同行对比 / 列头| P
  Risk -->|评分点或量子排行| P
  Risk -->|单点库| Lib["库档案"]
  Nav --> LibList["加密库列表"]
  LibList --> Lib
  Nav --> PrimList["原语列表"]
  PrimList --> Prim["原语档案"]
  AIm --> Prim
  P <--> Lib
  P <--> Prim
  Lib <--> Prim
  Search --> Entity["项目、库或原语档案"]
  Lens -->|命中行| Entity
  Lens -->|lens| Atlas["证据星图"]
  AIm -->|固定透镜| Atlas
  Entity -->|focus| Atlas
  Atlas --> Drawer["节点抽屉"]
  Drawer -->|打开详情| Entity
  Drawer -->|算法族| PrimList
  P -->|使用数据| Data["数据与 MCP"]
  P -->|线索说明| Contrib["提交线索"]
  Contrib --> GH["GitHub Issue 表单"]
  Entity -->|预填对象| GH
```

图中的“项目、库或原语档案”合并表示三个目标。单条连线表示可用入口，身份路径的步骤均可独立点击。

### 应用依赖与全局图的分界

```mermaid
flowchart LR
  P["项目报告"] -->|存在 formal 映射| A["应用依赖 · 项目与密码库"]
  P -->|另一入口 focus| G["全局证据星图"]
  A -->|图内点选或搜索| N["以 node 和 scope 切换根节点"]
  N -->|邻居或反查| N
  N -->|版本与清单| M["仓库与库的行内明细"]
  N -->|有 formal| P
  N -->|库或原语| E["相应档案"]
  A -->|图外项目命中| P
  A -->|储备按钮| D["下方市场和储备详情"]
  A <-->|本地切换| V["其余四个图视图"]
  V -->|侧栏选择市场和资产| D
  D -->|关联方、价格服务、样例节点| A
  D -->|市场标题| P
  D -->|地址和证据| X["Etherscan 或来源网站"]
```

### 关键跳转表

以下省略 `#/:lang/`。**新增** 指普通站内链接或 `navigate(to)`，通常用浏览器后退返回。**替换** 指 `navigate(to, true)`，后退跳过本次改动。**本地** 指不变更 URL，不建立历史。`navigate` 写入的 `history.state` 为 `null` 并手动派发 `hashchange`，没有统一的返回地址、来源页或表单 state。表格行通常支持点击与 Enter，详见 [DataTable](src/components/DataTable.tsx)。

| 源页面 | 触发操作/入口 | 目标页面 | 携带参数/状态（query/params/state） | 跳转条件与返回逻辑 |
|---|---|---|---|---|
| 任意页 | 品牌、独立看板、分组、类型快捷区 | 首页、board、对应菜单页、type | 语言、可选 category | 新增，通常清掉原筛选。窄屏导航横向滚动 |
| 任意页 | 中英文切换 | 当前页 | 原 Hash 只改语言段 | 替换，保留 id、query 和同一实例的状态 |
| 任意页、总览 | 搜索按钮、⌘/Ctrl+K、非输入区按 / | 搜索弹窗 → 页面、身份或实体 | `searchOpen`、本地搜索词 → 目标 page/id | Esc 关闭，选中关闭后新增。库需输入至少两个字符且有生产项目，原语需有项目 |
| 总览 | 快捷项目、摘要标题按钮、排行条、星图和数据入口 | project、scores、single-points、quantum、library、primitive、atlas、projects、data | 实体 id 或 `section=mcp` | 新增，快捷项按索引存在性显示 |
| 总览、for | 身份名称、前两步、详情步骤、示例、其他身份 | for/:audience 或配置目标 | 见下表，示例传实体 id | 新增，缺失示例跳过。未知身份替换回 for，以模块变量跨重挂载传递提示 |
| guide | 竖向 Tab、上一步、下一步、末步、页头 | 当前步骤、project/ethereum、glossary | 本地 step，示例固定 | 步骤本地，末步和页头新增。报告子组件保留实体链接 |
| 正文、术语表 | Term、关联词、词条行、算法链接 | glossary 或 primitive | `term=:id` 或 algoId | 正文和关联词新增，普通点词条行替换。手机再点同一行仅收折 |
| board | 瓦片、样例、标尺、库下项目、PQC、差异项目名 | 当前诊断侧栏 | `focus` 合并现有 query | 替换。按来源和屏宽滚动，筛选只淡化未命中项。高亮波及清搜索并重置 filter |
| board | 顶部工具、四项指标、机构表、库/原语名、完整报告、差异入口 | applications、atlas、method、scores、quantum、single-points、ai-math、directory、type、library、primitive、project、lens | 对应 id，差异固定 `claim_vs_code_gap` | 新增。诊断与差异行的报告链接才跨页 |
| directory | 类型行或名称、有仓库的热力图格 | type/:category 或 projects | `type`、`purpose` 来自图表行列 | 新增。热力图的表格替代视图没有格子跳转 |
| type | 过滤按钮、目录按钮、项目行、单点库及原语条 | projects、directory、project、library、primitive | `type=:category` 或实体 id | 新增。回目录按钮进无筛选目录 |
| projects、type | 勾选并点浮条对比 | compare | `ids` 为逗号分隔的有序项目 id | 勾选本地，1 项显示浮条，2–4 项可新增，第 5 项被拒。返回后勾选重置 |
| project | 同行对比 | compare | 当前项目加最多 3 个同类型已评分项目 | 有其他已评分同行才新增，按风险值距离选取，自身不在评分序列时取前几项 |
| compare | 添加、移除、列头、原语或共享项 | 当前页、project、primitive、library | 重写 `ids` 或传实体 id | 增删替换，少于 2 项显示引导，列失败可单独重试。详情新增 |
| project | 类型、关联项目、用途、因素、建议、单点图、证据 | type、project、primitive、library | category 或实体 id | 新增。拓扑点击只高亮，桑基图仅库节点下钻 |
| board、guide、project、compare | 解释文字中的 Markup | glossary、primitive、library 或 GitHub | term、algo、lib 或 repo 标记 | 按实际文本生成链接，普通未标记文字不可点 |
| project、data | 章节深链、报告章节栏、MCP 配置 | 当前章节或 data | `section`，配置入口为 `data?section=mcp` | 跨页新增，章节栏只滚动。深链找到元素后替换移除 section，保留其他参数 |
| project | 顶部下拉、页尾线索区、建议链接 | contribute 或外部表单 | project_id、表单种类 | 站内说明新增，外部新标签页 |
| libraries、primitives | 列表行、算法族柱 | library、primitive 或本地过滤 | PURL、algoId 或 fam | 行新增，柱图只筛原语列表 |
| library、primitive | 依赖方、使用者、实现库、实现原语、替换说明 | project、library、primitive、glossary | 实体 id 或 `term=pqc` | 新增。替换说明有内容时才显示该术语入口 |
| scores | 选择/清除定位、散点、替代表格项目名 | 当前页或 project | `focus=:projectId` 或路径 id | 定位替换，未评分项目可能没有散点。详情新增 |
| single-points、quantum、ai-math | 单点库行、迁移原语、关注条/标签下原语、项目排行 | library、primitive、project | 实体 id | 新增。量子类型筛选仅替换当前页 |
| lenses、lens | 透镜名、命中行、AI 附加链接、打开星图 | lens、project、library、primitive、ai-math、atlas | lensId、按 kind 分派的 id、`lens=:lensId` | 新增。AI 附加链接仅出现在 ai_math_watch 行 |
| ai-math | 星图按钮 | atlas | `lens=ai_math_watch` | 新增 |
| project、library、primitive | 在星图中定位 | atlas | `focus=project:…`、`library:…`、`primitive:…` | 新增。命中则打开抽屉，布局完成后定位 |
| atlas | 点节点、邻居、聚焦、关闭、打开详情、读屏按钮 | 抽屉、三类档案、primitives 或 projects | 本地 selected、实体 id | 邻居每组最多 40，切换和关闭本地。详情新增，族到原语列表且不带族筛选，读屏按钮到项目列表 |
| matrix、onchain | 点矩阵有效坐标、链上目标行 | project | 该行项目 id | 新增。矩阵空证据格也可点，表头和行名区不触发 |
| flow、method | 图表切换、展开说明 | 同页 | 本地 | 图表无跨页点击。method 正文另有术语链接 |
| project | 应用依赖按钮 | applications | `node=formal[project_id]` | 仅已映射项目可见，新增。例 `lido → proj:lido` |
| applications | 点图内节点、邻居、搜索结果、作用域或全图 | applications | `node` 与 `scope` | 新增，可逐步后退。相同根和范围不跳，全图设为 hub 与 all |
| applications | 图外项目、正式项目、库/原语档案、市场标题 | project、library、primitive | catalog 键、formal 或节点 id，标题固定 `aave-v3` | 新增。仓库入口通往 GitHub |
| applications | 储备按钮、市场 Tab、同价格源、返回全图 | 同页 | market、selected、query 或图内选择 | 本地。储备按钮清搜索并滚到下方，市场切换重置选择，返回全图清高亮 |
| applications | 储备关联方、服务或样例路径 | applications | 只传 `node` | 切回项目图并滚顶，链接不带 scope，默认 all。后退不能恢复本地 Tab |

### 身份路径目标清单

来自 [audiences.ts](src/audiences.ts) 与 [Paths.tsx](src/pages/Paths.tsx)。下表为从对应身份页直接打开的入口顺序，前两项也出现在首页和身份索引。示例实体按 `kind/id` 打开，外站标为 ↗。

| 身份后缀 | 步骤目标（按显示顺序） | 示例类型 |
|---|---|---|
| newcomer | `guide` → `project/binance` → `glossary` → `scores` | 项目 |
| exchange | `type/CEX` → `type/Custody` → `quantum?type=CEX` → `projects?type=CEX` | 项目 |
| foundation | `type/L2` → `type/L1` → `directory` → `single-points` → `projects?type=L2` | 项目 |
| researcher | `single-points` → `libraries` → `lens/claim_vs_code_gap` → `onchain` → `contribute` | 库 |
| engineer | `primitives` → `primitive/bn254-pairing` → `matrix` → `method` | 原语 |
| pq | `quantum` → `quantum?type=CEX` → `primitive/ecdsa-secp256k1` → `glossary?term=pqc` → `ai-math` | 原语 |
| contributor | `contribute` → `project/binance` → `library/pkg%3Anpm/%2540noble/curves` → GitHub intake Issues ↗ | 项目 |
| tools | `data?section=mcp` → `project/ethereum?section=use-data` → GitHub Releases ↗ → `data?section=files` | 项目 |

## 3. 页面状态与耦合点备注

### URL、全局与局部状态

| 范围 | 可恢复状态与默认值 | 边界及返回影响 |
|---|---|---|
| [路由器](src/router.ts) | 只读 `location.hash`。路径段过滤空串、逐段解码，语言之后第一段是 page，剩余段用 `/` 拼回一个 id | `href` 分段编码 id，用 URLSearchParams 编码 query。PURL 中的 `%40` 写入路径时为 `%2540`。外层 URL 的 search 不参与。非法百分号编码可能使解码抛错 |
| [App](src/App.tsx) | 路由动画 key 为 `page/id`，变更时重挂载并滚顶 | 只改语言或 query 保持实例。跨页后退可恢复 URL 字段，未做列表滚动、Tab、搜索词、勾选的统一快照 |
| [Zustand](src/store.ts) | 初始语言优先标准 Hash，其次 `cbom.lang`，再看浏览器是否中文。主题 `cbom.theme` 默认 dark，模式 `cbom.mode` 默认 plain | 三者用 localStorage。`searchOpen`、星图 `includeNonprod` 仅驻留内存，初始 false。库详情、矩阵、报告拓扑各自另设本地非生产开关 |
| [看板](src/pages/Board.tsx) | `filter=all/high/low/pqc/math/sdk`，`view=type/grade`，`tab=math/shor/pqc`，`focus` 默认 ethereum | 高风险 D/E，低风险 A/B。搜索、实体高亮、差异搜索、展开状态不入 URL。诊断详情异步加载，缺项目用首项 |
| [项目](src/pages/Projects.tsx) | `type`、`purpose`、`tag` 取数据枚举，`grade=A/B/C/D/E/?`，`scope=full/sdk_only`，`code=1` 仅已扫描 | 默认不限，未评级的问号编码为 `%3F`。名称/ID 搜索、排序和勾选本地。类型页也独立维护勾选 |
| [量子](src/pages/Quantum.tsx)、[评分](src/pages/Scores.tsx) | 分别使用 `type`、`focus`，默认全类型和无定位 | 更改时重建自身 query。评分定位可选未评分项目，散点数据会排除 unscored |
| [对比](src/pages/Compare.tsx) | `ids` 逗号分隔，去空白、去重，保留前四个合法且已知的 id | [解析器](src/lib/compare.ts) 忽略空项和重复项，只有非法、未知或超额项触发清理提示和替换。少于两项不渲染表，故单项时没有列头移除按钮 |
| [报告](src/pages/Project.tsx)、[数据](src/pages/Data.tsx) | `section` 对照树中 DOM id，最多试 20 个动画帧 | 命中才清除，不自动展开折叠项。缺章节或数据慢时可能保留参数。Data 直接从 Project 导入 useSectionParam，方法页不调用此钩子 |
| [术语](src/pages/Glossary.tsx) | `term` 需存在且长度 ≤64，非法时提示并替换回 glossary | 桌面默认首个匹配，筛掉当前词时可能显示其他词。≤859px 只在列表内展开指定项，折叠仍保留 URL。搜索词本地 |
| [星图](src/pages/Atlas.tsx) | `lens` 匹配 summary.lenses，`focus` 为 `family:ID`、`primitive:ID`、`library:PURL` 或 `project:ID` | 未知 lens 按 none，未知 focus 不触发选中。高亮优先级为图例、选中节点、透镜、分类。手动选透镜、点邻居、关闭或适配全图均不更新 URL，刷新可能重现旧抽屉 |
| [应用图](src/pages/ProjectStars.tsx) | `node` 必须在 [items](src/pages/applicationData.ts) 内，默认 `market:aave-v3:eip155:1:core`。`scope` 可取 `all/confirmed_non_dev/mixed/dev_only/unknown_dev_flag` | 未知值回退到 hub 或 all，不清 URL。根或范围变更清图搜索、清单和悬停。缺 WebGL2 时保留侧栏。上下两组 Tab、下方搜索和储备均本地，切市场默认 wstETH，未命中取首项 |
| 其余页面 | 导览 step、库生态/生产开关、原语族、链筛选、矩阵搜索/排序、图表视图、折叠项、各选择浮层均为本地 | [ProjectPicker](src/components/ProjectPicker.tsx) 选择、Esc 或点外部关闭并回焦。报告拓扑、证据与方法两项折叠以 mode 为 key，切模式重置，expert 默认展开。证据 Tab 会随外层卸载重置 |

[useValidatedQuery](src/components/useFilters.ts) 仅用于 board、projects、quantum、scores。[sanitize](src/lib/filters.ts) 对声明过的键静默移除 `all`，移除并提示超 64 字符或枚举外的值，保留未声明键。看板、项目的常规更新合并已有参数。对比、术语、星图和应用各有自己的规则。

### 重复功能、隐藏入口与兼容风险

| 位置 | 代码事实及重构时需要保留的区别 |
|---|---|
| 首页、看板、评分、方法 | 首页与看板提供摘要和下钻，首页/评分/方法复用 GradeByCategory。看板诊断只显示报告子集。品牌回首页，看板同时出现在顶级和“开始”内，激活时只高亮独立入口 |
| 首页、身份索引、搜索、导览 | 前两者共用 [AudienceIndex](src/pages/Paths.tsx)。[搜索](src/components/Search.tsx)只索引菜单项、八条身份和三类实体，未单列类型或透镜详情。导览复用 [报告组件](src/components/report.tsx)，示例固定 ethereum |
| 目录、类型、项目、比较 | 类型详情和项目筛选都列同类项目，只有类型页附组内汇总。`type` 直接按字符串筛，不校验类别，未知类型会露出未翻译的说明键。导航固定 11 类，索引仅保留有项目的 10 类。当前 `type/Privacy` 为空，从该页转 `projects?type=Privacy` 会移除筛选并显示全部项目 |
| 菜单选中态和标题 | `type` 点亮目录，`lens` 点亮透镜。项目、库、原语详情未映射回父菜单。`document.title` 只取 page 语言键，缺键时显示 `crypto-cbom · crypto-cbom`，不会使用实体名 |
| 已发布的深链 | [中文 README](../README.zh-CN.md) 与 [英文 README](../README.md) 已直接链接两种语言的页面，含 `project/ethereum` 和 `compare?ids=binance,okx,coinbase`。更改路径或参数时需同步检查这些入口 |
| 旧路由和无效地址 | `ecosystems`、`ecosystem` 替换时保留 id、丢弃 query。旧术语路径重建 term。`shared`、`gaps` 留有翻译键，未注册，也无到透镜的重定向。首页路径为空，`#/:lang/home` 只会命中兜底。普通未知页保留原 Hash |
| 非标准 Hash | 缺语言时 App 用当前语言重建路径，原 query 丢失。`Skip to content` 的 `#main` 与路由共用 Hash，会被规范化成 `#/:lang/main` 并显示首页。路由没有嵌套校验，多余尾段可能被忽略 |
| 固定目标 | [首页](src/pages/Home.tsx) 固定六个快捷项目，缺失时过滤。看板固定样例、标尺与部分原语，差异和 AI 入口绑定两个 lens id。身份步骤固定，示例动态过滤。评分、单点、方法、替换说明分别链接 `reference-profile / single-point / planning-likelihood / pqc` |
| 透镜与专项页 | [lenses](src/pages/Lenses.tsx) 和 [lens](src/pages/Lens.tsx) 共用工作区，命中区最大高度分别 360/620px。无 id 取首项，未知非空 id 提示并取首项。专题和同名透镜有重叠，筛选与排行逻辑分别实现 |
| 三套图 | 首页装饰和全局星图用 atlas.json。报告拓扑读取项目分片。应用图用打包的 [aave.json](src/pages/aave.json)、[索引](src/pages/atlas-data/index.json)、[正式映射](src/pages/atlas-data/formal.json) 和按需清单。应用内部 node 与全局 focus 格式不同，`scope` 也不同于项目筛选 |
| 应用固定入口 | 市场标题始终打开 `project/aave-v3`。全图固定 wstETH、USDC 和 tweetnacl 快捷入口。项目图搜索中的 catalog 项点击直达报告，图内节点先更新根。正式报告反向链接依赖 formal 映射 |
| 模式与数据口径 | 专业模式会显示更多规则、提交、PURL、概率和诊断字段。方法页的敏感性表固定为 v1、2026-12-16，其他区块读取导出数据。身份路径、显示模式和筛选均不构成访问控制 |

### 外链、新标签页与下载

按实际 `target` 和 `download` 属性分类。箭头图标不保证打开新标签页。仓库基址为 [TheLabLens/crypto-cbom](https://github.com/TheLabLens/crypto-cbom)，表单构造见 [nav.ts](src/nav.ts) 与 [Issue 模板](../.github/ISSUE_TEMPLATE/)。

| 入口 | 目标及参数 | 打开方式 |
|---|---|---|
| Header、Footer | GCC 官网 `www.gccofficial.org` | 新标签页 |
| Header GitHub、首页数据库入口 | 仓库、`/releases` | 新标签页 |
| Footer、data | 仓库、Releases，页脚另有 `/blob/main/NOTICE` | 同标签页。Releases 是发布列表，不直接下载数据库 |
| 身份 contributor、tools | `/issues?q=is%3Aissue+label%3Aintake`、`/releases` | 新标签页，基址在 audiences.ts 另写一份 |
| contribute | 跟踪 intake Issues、四类 `/issues/new?template=intake-{kind}.yml` | 新标签页，kind 为 project、dependency、security、mapping |
| contribute | `/blob/main/CONTRIBUTING.md`、`/blob/main/SECURITY.md` | 同标签页 |
| project | 菜单和页尾的 dependency、security、project 表单，建议区的 dependency 或 project | 新标签页，携带 `project_id`。站内没有提交确认弹窗 |
| library、primitive | 库安全表单 `affected=PURL`，两页映射纠错 `target_id=PURL 或 algoId` | 新标签页 |
| project 及复用正文 | 官网、docs、GitHub 组织、关系来源、仓库、提交树、部署来源、入口发现、声明、源码行、线索引用、Markup 仓库 | 同标签页。来源由档案或文本生成，部分仅专业模式显示 |
| library、primitive、ai-math | 库仓库、原语参考地址、研究主题下的论文/标准/项目等来源 | 同标签页，按数据有无显示 |
| applications | Address 组件的合约、实现、储备、预言机、SY/YT 地址，资产证据，仓库/提交树、样例和清单源码 | 新标签页，分别指向 Etherscan、来源站、GitHub |
| applications | 区块、包装资产底层地址、市场地址簿 | 同标签页，Etherscan 或从 raw 地址改写的 GitHub 文件 |
| project → 使用数据 | `./data/project/{编码后的项目 id}.json` | 新标签页打开原始 JSON |
| project 顶部与使用数据 | `./data/cyclonedx/{编码后的项目 id}.cdx.json` | 同一文件的两个 download 入口 |
| data → 站点文件 | `./data/` 下 summary、atlas、libs、lib-versions、onchain、methodology、glossary 七个 JSON | 同标签页普通链接。含 `<id>` 的 project 和 cyclonedx 两行只有模板文字 |
| projects、single-points、quantum | 当前结果 CSV，view 分别为 `projects`、`single-points`、`quantum` | 客户端生成，随筛选或排序变化 |
| library、primitive、project | 依赖方 `library-{生态}-{库名}`、使用项目 `primitive-{id}`、项目原语 `project-{id}-primitives` | 客户端 CSV，库名和生态经 slug 处理。列表导出当前数据，项目报告直接导出 masks |

[CSV 工具](src/lib/csv.ts) 使用 Blob 下载 `crypto-cbom-{view}-{generated_at 前十位}.csv`。[ExportButton](src/components/ExportButton.tsx) 无数据时禁用，失败显示提示。[UseData](src/components/UseData.tsx) 直接调用下载函数。[术语页](src/pages/Glossary.tsx)复制链接，报告和数据页复制 MCP、CLI 或配置文本，[复制按钮](src/components/CopyButton.tsx) 失败时提示手动复制，不触发路由或执行命令。

### 数据依赖、故障边界与验证记录

- [data.ts](src/data.ts) 按相对路径读取 `./data/`，在模块内缓存 Promise，包括失败结果。大部分页面用 summary 索引。project、guide、compare 和看板诊断另取项目分片，库与原语详情用 libs，术语表用 glossary，星图用 atlas，链上页用 onchain，方法页用 methodology。应用依赖使用打包快照，可独立显示。
- 主要资源失败通常由 [Loading](src/components/ui.tsx) 显示错误。未知项目按 id 请求分片，缺失时显示 HTTP 或 JSON 解析错误。未知库/原语在索引查找后显示 id 错误。库版本失败可回退到单点摘要，类型页可标注部分数据，对比页可逐列重新请求。全局搜索的 Promise.all 没有单独的失败界面。App 未设置全局渲染错误边界。
- **两套快照的差异**。工作区已有的 `web/public/data` 是 2026-12-17 的忽略文件，含 247 个项目，methodology 缺少 `source_repos` 和 `onchain_projects`。[Method.tsx](src/pages/Method.tsx#L159) 格式化时抛错，页面白屏。应用图外目录的 253 个项目中，33 个没有相应档案。用当前 [构建脚本](../pipelines/build_db.py) 和 [站点导出器](../cbom/site.py#L405) 在临时目录重新生成 280 个项目后，方法页和抽查的缺失档案均正常，27 个正式映射及 253 个图外项目均匹配。原工作区快照未改动。
- **可进入星图但无法定位**。按 [节点类型和 id](src/graph/atlas.ts) 联合核对新导出数据，280 个项目全部有节点，888 个库中 44 个无库节点，135 个原语中 7 个无原语节点。`kyber` 只命中同名项目。档案仍显示星图按钮，目标页未提供定位失败提示。
- **验证范围**。比对路由、菜单、组件、身份配置、实体目标和静态文件。用临时 Vite 构建在 Chromium 打开首页及全部 27 个注册 page 的代表地址，另查八条身份路径、搜索弹窗、报告证据 Tab 和线索菜单、移动端线索 Tab、兼容地址、未知页、异常参数和抽屉。TypeScript 检查、104 个单元测试、[3 个应用依赖 E2E](e2e/applications.spec.ts) 通过。三个 Mermaid 图已本地渲染。外部网站、表单提交、所有实体组合及线上部署未逐项实测。

</details>
