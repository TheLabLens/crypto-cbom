# Aave V3 应用依赖页面

## 前端快速启动

在仓库根目录使用 Node.js 22.12+ 和 npm。单独开发应用依赖页面可以直接用随代码提交的 [aave.json](../../web/src/pages/aave.json) 和 [Step 4 分片](../../web/src/pages/atlas-data/)，无需服务器连接或 RPC 密钥。

```sh
cd web
npm ci
npm run dev
```

在 Vite 输出的本地地址后加 `#/zh/applications` 或 `#/en/applications`。完整站点的搜索及独立项目、库和原语档案需要先按[主项目快速开始](../../README.zh-CN.md#快速开始)生成站点分片。

| 修改内容 | 文件 |
|---|---|
| 项目 ⇄ 仓库 ⇄ 密码库 ⇄ 原语，按仓库加载清单 | [ProjectStars.tsx](../../web/src/pages/ProjectStars.tsx) |
| 市场与资产星图、视角切换 | [ApplicationStars.tsx](../../web/src/pages/ApplicationStars.tsx) |
| 市场切换、搜索、资产路径、合约列表 | [Applications.tsx](../../web/src/pages/Applications.tsx) |
| 本页布局与移动端 | [applications.css](../../web/src/pages/applications.css) |
| 主题、字体、颜色变量 | [styles.css](../../web/src/styles.css) |
| 页面路由、导航和翻译 | [App.tsx](../../web/src/App.tsx)、[nav.ts](../../web/src/nav.ts)、[i18n.ts](../../web/src/i18n.ts) |
| 项目详情入口 | [Project.tsx](../../web/src/pages/Project.tsx) |

提交前在 web 目录执行 `npm run build`。检查深浅色、中英文和手机宽度。用 wstETH 核对 stETH、Lido 与 Chainlink 两条路径，选择 cbBTC 检查另外四项共用价格源的储备，还要测试空搜索、切换市场及外部链接。

## 项目星图

默认中心是 Aave V3 Core。首圈包含 Aave V3、36 个资产关联主体和 Chainlink Data Feeds。每层只显示当前中心的局部关系，图例随之变化。搜索覆盖完整 Step 4 索引。未绑定 Atlas 对象的正式项目只提供独立档案入口。通过 `#/zh/applications?node=proj%3Alido` 可以直接打开 Lido，用浏览器前进、后退回看查询。项目父子关系、同储备关系和代码依赖分别展示，不自动继承仓库或推断调用。

**4E 身份与证据。** [导出器](../export_atlas_site.py) 按上游运行和区块校验数据，以网络和地址对齐 Core。以 Atlas 对象 ID 连接 CBOM 项目 ID，仓库按仓库键和提交标识，库按 PURL，原语按 algo_id。4C 的 65 条仓库记录中排除一条未核实的查找占位，保留 64 个仓库。其中 48 仓有库观测。WETH9 的包装角色不产生发行主体。其他市场不继承 Core 的核验结果。

**4F 站点导出。** 本地具备原始 warehouse 和正式登记数据时，从仓库根目录运行 `python pipelines/export_atlas_site.py`，更新 atlas-data 下的 index.json、formal.json 和逐仓清单分片。先校验上游索引与输入产物，再生成站点文件。分片只提供应用侧需要的字段，原始证据留在 warehouse。刷新 aave.json 后须用同批次 Step 4 运行重新导出。部署静态站点无需连接服务器。

**4G 交互与验收。** 作用域按仓库与 PURL 汇总，包含明确非开发、仅开发、未知和混合。展开“版本与清单”检查每条原始观测。原语是库能力映射。wstETH 和 USDC 样板分别展示源码和清单证据，部署构建及交易执行仍未证实。运行 `python -m pytest -q tests` 和 web 目录下的 `npm run build`。在 web 启动 `npm run dev -- --port 5187` 后执行 `npm run test:e2e`，可通过 ATLAS_URL 和 CHROMIUM_PATH 指定站点和浏览器。

## 数据约定

`blocks` 依次记录储备登记、深层归属、市场部署的观测区块。`markets[]` 含市场名、地址簿来源、储备数、合约与资产。Ethereum 上的资产按规范化地址识别。四个市场共 94 条登记，去重后 78 个地址。每项资产的 `oracle` 是该市场配置的一级源。Core 才有进一步核验的 `asset`（关联方）、`role`、`wrapper`（底层地址）和 `price`（价格服务）。缺失字段表示待核验或超出该市场的采集范围。配置数据无法单独证明历史调用频率。

[研究报告](../../reports/expansion/aave-ethereum-step3b.zh-CN.md)记录了区块哈希、覆盖率和缺口。来源包括固定版本的 [Aave 地址簿](https://github.com/aave-dao/aave-address-book/tree/6aa961b07362da6dfe70fee4b6c9e6b0b066c499)、Ethereum 主网状态、[合约和价格资料](trace_collect.py)与[项目归属来源](markets_sources.py)。

## 在数据主机上更新快照

从仓库根目录执行。采集依赖可用 `python -m pip install '.[atlas]'` 安装。已有三个已完成运行及其文件时，可直接执行最后的导出步骤。原始证据、SQLite、源码缓存和运行清单位于 Git 忽略的 `warehouse/`。

| 阶段 | 按顺序执行的脚本（均在 pipelines/atlas 下） |
|---|---|
| Core 储备 | `collect.py` → `parse.py RUN_ID` → `qa.py RUN_ID` |
| 深层路径 | `trace_collect.py` → `trace_parse.py RUN_ID` |
| 四市场部署 | `markets_collect.py` → `markets_sources.py RUN_ID` → `markets_publish.py RUN_ID` |

每阶段使用该阶段采集器产生的 RUN_ID。新采集依赖外部来源的可用性，观测区块会变化。初筛可选用 reports/expansion 中的 repositories-2026-12-12.csv、web3-ecosystems-2026-12-06.csv。缺失时仓库历史清单匹配值留空，生态目录线索跳过。

```sh
python pipelines/export_aave_site.py > warehouse/aave.next.json &&
  mv warehouse/aave.next.json web/src/pages/aave.json
```

导出器只读 SQLite 与阶段文件。检查快照差异、报告统计和构建结果后，再提交新版本。
