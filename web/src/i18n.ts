import { useStore } from './store'

export type Lang = 'zh' | 'en'

const zh = {
  // navigation
  'nav.explore': '探索', 'nav.catalog': '目录', 'nav.risk': '风险', 'nav.data': '数据',
  'page.home': '总览', 'page.atlas': '证据星图', 'page.matrix': '原语矩阵', 'page.flow': '证据流',
  'page.projects': '项目', 'page.primitives': '密码学原语', 'page.libraries': '加密库', 'page.ecosystems': '生态分类',
  'page.quantum': '量子风险', 'page.shared': '共享依赖', 'page.gaps': '声明与代码差异', 'page.lenses': '分析透镜',
  'page.onchain': '链上部署', 'page.method': '方法与基准', 'page.data': '数据与工具',
  'page.atlas.d': '全部项目、库、原语和算法族的环形拓扑，可缩放拖动', 'page.matrix.d': '项目 × 原语的证据热力图',
  'page.flow.d': '从项目分类经证据类型流向算法族', 'page.projects.d': '234 个项目的证据档案',
  'page.primitives.d': '按算法族组织的签名、哈希与证明系统', 'page.libraries.d': '被项目依赖的加密实现库',
  'page.ecosystems.d': 'L1、L2、跨链桥、ZK、DeFi、钱包', 'page.quantum.d': '哪些项目依赖 Shor 可破的原语',
  'page.shared.d': '被多个项目共同依赖的单点库', 'page.gaps.d': '只有一条证据支持的项目与原语组合',
  'page.lenses.d': '用 SQL 定义的筛选视图', 'page.onchain.d': 'EVM 合约与 Solana 程序的字节码证据',
  'page.method.d': '证据层级、扫描范围与基准评测', 'page.data.d': '数据库下载与 cbom 命令行',
  'nav.github': '在新标签页打开 GitHub 仓库',
  'nav.search': '搜索', 'nav.searchHint': '搜索项目、原语、库或页面', 'nav.theme': '切换主题', 'nav.lang': 'EN',
  'nav.go': '前往', 'nav.entities': '条目', 'nav.pages': '页面',
  // home
  'hero.kicker': 'WEB3 CRYPTOGRAPHIC BILL OF MATERIALS',
  'hero.title': '每条链用了哪些密码学，\n证据都在这里。',
  'hero.lede': '扫描协议的依赖、源码和链上部署，再与官方文档对照。每个签名、哈希和证明系统都能追溯到具体的提交、文件行或合约字节码。',
  'hero.atlas': '进入证据星图', 'hero.search': '搜索任意项目或原语',
  'home.directory': '导航', 'home.directory.d': '数据集按四个方向组织。每个入口旁是它的实时数据。',
  'home.release': '数据发布', 'home.layers': '四层证据环', 'home.layers.d': '星图从中心向外依次是算法族、原语、实现库与项目；每条连线都对应可打开核对的证据。',
  // stats
  'stat.projects': '项目', 'stat.repos': '仓库', 'stat.libraries': '加密库', 'stat.primitives': '原语',
  'stat.code': '代码证据', 'stat.onchain': '链上目标', 'stat.deps': '依赖观测', 'stat.claims': '官方声明',
  'stat.links': '连线', 'stat.scanned': '已做代码层扫描',
  // layers / rings
  'layer.family': '算法族', 'layer.primitive': '原语', 'layer.library': '实现库', 'layer.project': '项目',
  'layer.source': '代码来源', 'layer.component': '组件',
  // evidence
  'ev.claim': '官方声明', 'ev.dep': '生产依赖', 'ev.depNonprod': '非生产依赖', 'ev.path': '路径特征', 'ev.source': '源码确认', 'ev.onchain': '链上证据',
  'ev.claim.d': '官方文档或规范写明使用', 'ev.dep.d': '生产代码的依赖清单引入了实现该原语的库',
  'ev.depNonprod.d': '只在测试、文档、构建或开发依赖中出现', 'ev.path.d': '文件路径表明存在相关实现（T0）',
  'ev.source.d': '源码调用了相关 API 或包含算法常量，并排除了注释（T3）', 'ev.onchain.d': '合约字节码、已验证源码或 Solana 程序导入了相关能力',
  // atlas
  'atlas.layout': '正在计算布局', 'atlas.fit': '适配视图', 'atlas.zoomIn': '放大', 'atlas.zoomOut': '缩小',
  'atlas.filters': '证据类型', 'atlas.category': '项目分类', 'atlas.all': '全部分类', 'atlas.lens': '透镜', 'atlas.noLens': '不使用透镜',
  'atlas.hint': '拖动平移 · 滚轮缩放 · 点击节点查看证据', 'atlas.neighbours': '{n} 个关联节点', 'atlas.open': '打开详情',
  'atlas.focus': '定位', 'atlas.clear': '清除选择', 'atlas.weight': '权重',
  // tables & filters
  'tbl.name': '名称', 'tbl.category': '分类', 'tbl.repos': '仓库', 'tbl.primitives': '原语', 'tbl.evidence': '证据',
  'tbl.quantum': '量子风险', 'tbl.family': '算法族', 'tbl.type': '类型', 'tbl.projects': '项目', 'tbl.eco': '生态',
  'tbl.algos': '原语', 'tbl.scanned': '代码扫描', 'tbl.chain': '链', 'tbl.target': '目标', 'tbl.findings': '发现',
  'tbl.reason': '命中原因', 'tbl.rows': '{n} 行', 'filter.search': '筛选…', 'filter.all': '全部', 'filter.scannedOnly': '仅已扫描',
  'filter.nonprod': '含非生产代码',
  // project
  'p.repos': '仓库', 'p.onchain': '链上部署', 'p.primitives': '原语', 'p.claims': '官方声明', 'p.topology': '项目拓扑',
  'p.notScanned': '尚未做代码层扫描，仅有依赖与声明证据。', 'p.scanned': '已完成依赖、源码与链上扫描。',
  'p.components': '{n} 个组件', 'p.role': '角色', 'p.lang': '语言', 'p.commit': '扫描提交', 'p.status': '清单状态',
  'p.address': '地址', 'p.chain': '链', 'p.source': '来源', 'p.quantumMix': '量子状态分布', 'p.versions': '版本',
  'p.files': '{n} 个文件', 'p.inAtlas': '在星图中定位', 'p.tabs.primitives': '原语与证据', 'p.tabs.sources': '仓库与部署', 'p.tabs.claims': '官方声明',
  'p.noClaims': '暂无收录的官方声明。',
  // primitive / library
  'a.family': '算法族', 'a.primitive': '类型', 'a.params': '参数', 'a.quantum': '量子状态', 'a.assumption': '安全假设', 'a.ref': '标准',
  'a.projects': '使用它的项目', 'a.libs': '实现它的库', 'a.none': '暂无项目证据。', 'a.byFamily': '按算法族',
  'l.eco': '生态', 'l.repo': '源码仓库', 'l.algos': '提供的原语', 'l.projects': '生产代码中依赖它的项目', 'l.nonprod': '仅在非生产代码中出现',
  // ecosystems
  'eco.projects': '{n} 个项目', 'eco.top': '最常用的原语', 'eco.shor': 'Shor 可破占比',
  // quantum
  'q.title': '量子风险', 'q.lede': 'Shor 算法可在大规模量子计算机上破解椭圆曲线、配对与 RSA；Grover 算法会削弱哈希与对称密码的安全边际。下面只统计有生产环境证据的使用。',
  'q.exposed': '依赖 Shor 可破原语的项目', 'q.byCategory': '各分类的量子状态构成', 'q.ranking': '暴露最多的项目',
  'q.pq': '已出现抗量子原语的项目', 'q.pqNone': '暂无项目。', 'q.migrate': '迁移优先级最高的原语',
  'q.vulnerable_shor': 'Shor 可破', 'q.vulnerable_grover': 'Grover 削弱', 'q.quantum_safe': '抗量子', 'q.unknown': '未评估',
  // flow
  'flow.title': '证据流', 'flow.lede': '左侧是项目分类，中间是证据类型，右侧是算法族。带宽表示（项目，原语）组合的数量。',
  // onchain
  'oc.title': '链上部署', 'oc.lede': '登记的 EVM 合约与 Solana 程序。我们读取字节码、跟随代理实现、识别预编译与系统调用，并扫描已验证源码。',
  'oc.methods': '证据方式', 'oc.method.bytecode': '字节码', 'oc.method.verified_source': '已验证源码', 'oc.method.syscall': '系统调用',
  'oc.method.native_program': '原生程序', 'oc.method.native_program_ref': '原生程序引用',
  // method
  'm.title': '方法与基准', 'm.lede': '一条结论可以同时有多类证据。我们分别记录，不互相推出。',
  'm.levels': '证据层级', 'm.bench': '基准评测', 'm.benchLede': '51 个基准项目、人工复核过的标注。召回率 = 找到的已用原语比例；精确率只按人工标注的“未使用”计算。',
  'm.track': '证据轨', 'm.recall': '召回率', 'm.precision': '精确率', 'm.fp': '误报', 'm.coverage': '清单扫描覆盖', 'm.limits': '已知局限',
  'm.limit1': '依赖和源码证据说明代码具备这项能力，不等于每条执行路径都调用它。',
  'm.limit2': '代码层与链上扫描目前只覆盖 51 个基准项目，其他项目只有依赖与声明证据。',
  'm.limit3': '字节码分析无法追踪经过内部跳转传入的预编译地址，也不展开 Diamond 与 Aragon 代理。',
  'm.limit4': '基准标注从扫描结果出发复核，源码扫描的召回率可能偏高。',
  // data
  'd.title': '数据与工具', 'd.lede': '全部证据以 JSONL / YAML 存在 Git 中，每次发布都会生成 DuckDB 与 SQLite 数据库。',
  'd.downloads': '下载', 'd.cli': '命令行', 'd.files': '站点数据文件', 'd.tables': '核心表',
  // lenses
  'lens.hits': '{n} 个命中', 'lens.open': '在星图中查看', 'lens.nodes': '命中节点',
  // common
  'common.loading': '加载中', 'common.error': '数据加载失败', 'common.projects': '个项目', 'common.open': '打开', 'common.more': '查看全部',
  'common.github': 'GitHub', 'common.download': '下载数据库', 'common.noResults': '没有匹配结果', 'common.close': '关闭',
  'kind.project': '项目', 'kind.primitive': '原语', 'kind.library': '加密库', 'kind.family': '算法族', 'kind.category': '分类', 'kind.page': '页面',
  'kind.repo': '仓库', 'kind.target': '链上目标', 'kind.component': '组件',
  'kind.api': 'API 调用', 'kind.constant': '算法常量', 'kind.path': '路径特征', 'kind.precompile': 'EVM 预编译', 'kind.opcode': 'EVM 操作码',
  'kind.bytecode': '字节码常量', 'kind.syscall': 'Solana 系统调用', 'kind.verified': '已验证源码', 'kind.native': '原生程序',
  'footer.note': '数据以 Apache-2.0 许可发布。依赖映射说明库具备的能力；实际调用需结合版本、功能开关与调用路径判断。',
}

const en: typeof zh = {
  'nav.explore': 'Explore', 'nav.catalog': 'Catalogue', 'nav.risk': 'Risk', 'nav.data': 'Data',
  'page.home': 'Overview', 'page.atlas': 'Evidence atlas', 'page.matrix': 'Primitive matrix', 'page.flow': 'Evidence flow',
  'page.projects': 'Projects', 'page.primitives': 'Primitives', 'page.libraries': 'Libraries', 'page.ecosystems': 'Ecosystems',
  'page.quantum': 'Quantum risk', 'page.shared': 'Shared dependencies', 'page.gaps': 'Claim vs code', 'page.lenses': 'Lenses',
  'page.onchain': 'On-chain', 'page.method': 'Method & benchmark', 'page.data': 'Data & tools',
  'page.atlas.d': 'Ring topology of every project, library, primitive and family; pan and zoom', 'page.matrix.d': 'Evidence heatmap of projects × primitives',
  'page.flow.d': 'From project categories through evidence kinds to families', 'page.projects.d': 'Evidence profiles for 234 projects',
  'page.primitives.d': 'Signatures, hashes and proof systems by family', 'page.libraries.d': 'Crypto implementations that projects depend on',
  'page.ecosystems.d': 'L1, L2, bridges, ZK, DeFi and wallets', 'page.quantum.d': 'Which projects rely on Shor-breakable primitives',
  'page.shared.d': 'Libraries that many projects share', 'page.gaps.d': 'Project and primitive pairs backed by one evidence track only',
  'page.lenses.d': 'Filtered views defined in SQL', 'page.onchain.d': 'Bytecode evidence from EVM contracts and Solana programs',
  'page.method.d': 'Evidence levels, scan scope and benchmark', 'page.data.d': 'Database downloads and the cbom CLI',
  'nav.github': 'Open GitHub repository in a new tab',
  'nav.search': 'Search', 'nav.searchHint': 'Search projects, primitives, libraries or pages', 'nav.theme': 'Toggle theme', 'nav.lang': '中文',
  'nav.go': 'Go to', 'nav.entities': 'Entries', 'nav.pages': 'Pages',
  'hero.kicker': 'WEB3 CRYPTOGRAPHIC BILL OF MATERIALS',
  'hero.title': 'What cryptography every chain runs,\nwith the evidence attached.',
  'hero.lede': 'We scan protocol dependencies, source code and deployments, then compare them with official documentation. Every signature, hash and proof system links back to a commit, a line of code or contract bytecode.',
  'hero.atlas': 'Enter the evidence atlas', 'hero.search': 'Search any project or primitive',
  'home.directory': 'Directory', 'home.directory.d': 'The dataset is organised in four directions. Each entry shows its live numbers.',
  'home.release': 'Data release', 'home.layers': 'Four evidence rings', 'home.layers.d': 'From the centre outwards the atlas shows families, primitives, libraries and projects; every link is evidence you can open and check.',
  'stat.projects': 'projects', 'stat.repos': 'repositories', 'stat.libraries': 'libraries', 'stat.primitives': 'primitives',
  'stat.code': 'code findings', 'stat.onchain': 'on-chain targets', 'stat.deps': 'dependency observations', 'stat.claims': 'official claims',
  'stat.links': 'links', 'stat.scanned': 'code-scanned',
  'layer.family': 'Family', 'layer.primitive': 'Primitive', 'layer.library': 'Library', 'layer.project': 'Project',
  'layer.source': 'Source', 'layer.component': 'Component',
  'ev.claim': 'Official claim', 'ev.dep': 'Production dependency', 'ev.depNonprod': 'Non-production dependency', 'ev.path': 'Path rule', 'ev.source': 'Confirmed source', 'ev.onchain': 'On-chain',
  'ev.claim.d': 'Official documentation or a specification states it', 'ev.dep.d': 'A production manifest pulls in a library that implements it',
  'ev.depNonprod.d': 'Only in test, docs, build or dev dependencies', 'ev.path.d': 'File paths show a related implementation (T0)',
  'ev.source.d': 'Source calls a related API or contains its constants, outside comments (T3)', 'ev.onchain.d': 'Bytecode, verified source or a Solana program imports the capability',
  'atlas.layout': 'Computing layout', 'atlas.fit': 'Fit view', 'atlas.zoomIn': 'Zoom in', 'atlas.zoomOut': 'Zoom out',
  'atlas.filters': 'Evidence kinds', 'atlas.category': 'Category', 'atlas.all': 'All categories', 'atlas.lens': 'Lens', 'atlas.noLens': 'No lens',
  'atlas.hint': 'Drag to pan · scroll to zoom · click a node for its evidence', 'atlas.neighbours': '{n} connected nodes', 'atlas.open': 'Open page',
  'atlas.focus': 'Locate', 'atlas.clear': 'Clear selection', 'atlas.weight': 'Weight',
  'tbl.name': 'Name', 'tbl.category': 'Category', 'tbl.repos': 'Repos', 'tbl.primitives': 'Primitives', 'tbl.evidence': 'Evidence',
  'tbl.quantum': 'Quantum', 'tbl.family': 'Family', 'tbl.type': 'Type', 'tbl.projects': 'Projects', 'tbl.eco': 'Ecosystem',
  'tbl.algos': 'Primitives', 'tbl.scanned': 'Code scan', 'tbl.chain': 'Chain', 'tbl.target': 'Target', 'tbl.findings': 'Findings',
  'tbl.reason': 'Reason', 'tbl.rows': '{n} rows', 'filter.search': 'Filter…', 'filter.all': 'All', 'filter.scannedOnly': 'Scanned only',
  'filter.nonprod': 'Include non-production',
  'p.repos': 'Repositories', 'p.onchain': 'Deployments', 'p.primitives': 'Primitives', 'p.claims': 'Official claims', 'p.topology': 'Project topology',
  'p.notScanned': 'No code-layer scan yet; only dependency and claim evidence.', 'p.scanned': 'Dependency, source and on-chain scans completed.',
  'p.components': '{n} components', 'p.role': 'Role', 'p.lang': 'Language', 'p.commit': 'Scanned commit', 'p.status': 'Manifest status',
  'p.address': 'Address', 'p.chain': 'Chain', 'p.source': 'Source', 'p.quantumMix': 'Quantum status mix', 'p.versions': 'Versions',
  'p.files': '{n} files', 'p.inAtlas': 'Locate in atlas', 'p.tabs.primitives': 'Primitives & evidence', 'p.tabs.sources': 'Repos & deployments', 'p.tabs.claims': 'Official claims',
  'p.noClaims': 'No official claims recorded yet.',
  'a.family': 'Family', 'a.primitive': 'Type', 'a.params': 'Parameters', 'a.quantum': 'Quantum status', 'a.assumption': 'Assumption', 'a.ref': 'Standard',
  'a.projects': 'Projects using it', 'a.libs': 'Libraries implementing it', 'a.none': 'No project evidence yet.', 'a.byFamily': 'By family',
  'l.eco': 'Ecosystem', 'l.repo': 'Source repository', 'l.algos': 'Primitives provided', 'l.projects': 'Projects depending on it in production', 'l.nonprod': 'Only in non-production code',
  'eco.projects': '{n} projects', 'eco.top': 'Most used primitives', 'eco.shor': 'Shor-breakable share',
  'q.title': 'Quantum risk', 'q.lede': 'Shor’s algorithm breaks elliptic curves, pairings and RSA on a large quantum computer; Grover’s algorithm narrows the security margin of hashes and symmetric ciphers. Only production evidence is counted.',
  'q.exposed': 'projects rely on Shor-breakable primitives', 'q.byCategory': 'Quantum status by category', 'q.ranking': 'Most exposed projects',
  'q.pq': 'Projects already using post-quantum primitives', 'q.pqNone': 'None yet.', 'q.migrate': 'Highest-priority primitives to migrate',
  'q.vulnerable_shor': 'Shor-breakable', 'q.vulnerable_grover': 'Grover-weakened', 'q.quantum_safe': 'Post-quantum', 'q.unknown': 'Unassessed',
  'flow.title': 'Evidence flow', 'flow.lede': 'Project categories on the left, evidence kinds in the middle, families on the right. Band width is the number of (project, primitive) pairs.',
  'oc.title': 'On-chain deployments', 'oc.lede': 'Registered EVM contracts and Solana programs. We read bytecode, follow proxy implementations, detect precompiles and syscalls, and scan verified source.',
  'oc.methods': 'Evidence method', 'oc.method.bytecode': 'Bytecode', 'oc.method.verified_source': 'Verified source', 'oc.method.syscall': 'Syscall',
  'oc.method.native_program': 'Native program', 'oc.method.native_program_ref': 'Native program ref',
  'm.title': 'Method & benchmark', 'm.lede': 'A finding can have several kinds of evidence. We record each separately and never infer one from another.',
  'm.levels': 'Evidence levels', 'm.bench': 'Benchmark', 'm.benchLede': '51 benchmark projects with human-reviewed labels. Recall is the share of used primitives found; precision counts only labels reviewed as unused.',
  'm.track': 'Evidence track', 'm.recall': 'Recall', 'm.precision': 'Precision', 'm.fp': 'False positives', 'm.coverage': 'Manifest scan coverage', 'm.limits': 'Known limits',
  'm.limit1': 'Dependency and source evidence shows that code can use a primitive, not that every execution path calls it.',
  'm.limit2': 'Code-layer and on-chain scans cover the 51 benchmark projects so far; other projects have dependency and claim evidence only.',
  'm.limit3': 'Bytecode analysis cannot follow precompile addresses passed through internal jumps, and does not expand Diamond or Aragon proxies.',
  'm.limit4': 'Benchmark labels were reviewed starting from scanner output, so source-scan recall is probably overstated.',
  'd.title': 'Data & tools', 'd.lede': 'All evidence lives in Git as JSONL and YAML. Each release also ships DuckDB and SQLite databases.',
  'd.downloads': 'Downloads', 'd.cli': 'Command line', 'd.files': 'Site data files', 'd.tables': 'Core tables',
  'lens.hits': '{n} hits', 'lens.open': 'View in atlas', 'lens.nodes': 'Matched nodes',
  'common.loading': 'Loading', 'common.error': 'Could not load data', 'common.projects': 'projects', 'common.open': 'Open', 'common.more': 'View all',
  'common.github': 'GitHub', 'common.download': 'Download databases', 'common.noResults': 'No matches', 'common.close': 'Close',
  'kind.project': 'Project', 'kind.primitive': 'Primitive', 'kind.library': 'Library', 'kind.family': 'Family', 'kind.category': 'Category', 'kind.page': 'Page',
  'kind.repo': 'Repository', 'kind.target': 'On-chain target', 'kind.component': 'Component',
  'kind.api': 'API call', 'kind.constant': 'Constant', 'kind.path': 'Path rule', 'kind.precompile': 'EVM precompile', 'kind.opcode': 'EVM opcode',
  'kind.bytecode': 'Bytecode constant', 'kind.syscall': 'Solana syscall', 'kind.verified': 'Verified source', 'kind.native': 'Native program',
  'footer.note': 'Data released under Apache-2.0. Dependency mappings show what a library can do; whether code calls it depends on versions, features and call paths.',
}

export type Key = keyof typeof zh
const dicts: Record<Lang, Record<Key, string>> = { zh, en }

const CATEGORY: Record<string, [string, string]> = {
  L1: ['公链 L1', 'Layer 1'], L2: ['二层 L2', 'Layer 2'], Bridge: ['跨链桥', 'Bridges'], ZK: ['零知识', 'ZK'],
  DeFi: ['DeFi', 'DeFi'], Infra: ['基础设施', 'Infrastructure'], Wallet: ['钱包', 'Wallets'], Other: ['其他', 'Other'],
}
const FAMILY: Record<string, [string, string]> = {
  ECC: ['椭圆曲线', 'Elliptic curve'], Pairing: ['配对', 'Pairing'], Lattice: ['格', 'Lattice'], 'Hash-based': ['哈希', 'Hash-based'],
  Symmetric: ['对称密码', 'Symmetric'], RSA: ['RSA', 'RSA'], Isogeny: ['同源', 'Isogeny'], 'Code-based': ['编码', 'Code-based'],
  'Finite-field': ['有限域', 'Finite field'], Other: ['其他', 'Other'],
}
const PRIMITIVE: Record<string, [string, string]> = {
  Signature: ['签名', 'Signature'], Hash: ['哈希', 'Hash'], 'ZK-Proof': ['零知识证明', 'ZK proof'], Commitment: ['承诺', 'Commitment'],
  KDF: ['密钥派生', 'KDF'], Encryption: ['加密', 'Encryption'], VRF: ['可验证随机函数', 'VRF'], 'MPC-TSS': ['门限签名', 'MPC / TSS'],
  KEM: ['密钥封装', 'KEM'], MAC: ['消息认证码', 'MAC'], 'Key-Agreement': ['密钥协商', 'Key agreement'], Other: ['其他', 'Other'],
}

export function translate(lang: Lang, key: Key, vars?: Record<string, string | number>) {
  let s = dicts[lang][key] ?? key
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v))
  return s
}
export function useT() {
  const lang = useStore((s) => s.lang)
  const pick = (table: Record<string, [string, string]>, k: string) => table[k]?.[lang === 'zh' ? 0 : 1] ?? k
  return {
    lang,
    t: (key: Key | (string & {}), vars?: Record<string, string | number>) => translate(lang, key as Key, vars),
    category: (k: string) => pick(CATEGORY, k),
    family: (k: string) => pick(FAMILY, k),
    primitive: (k: string) => pick(PRIMITIVE, k),
    num: (n: number) => n.toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US'),
    pct: (n: number | null | undefined) => (n == null ? '—' : `${(n * 100).toFixed(1)}%`),
  }
}
