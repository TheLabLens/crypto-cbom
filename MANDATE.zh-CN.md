# Crypto-cbom 使命与原则（Mandate）

> **我们相信，可验证的密码学透明度，是 Web3 长期安全的底线。**

---

## 我们为什么存在

Web3 行业投入了大量精力审计业务逻辑与智能合约，却常常把底层密码学原语、开源加密库和协议实现当作“理所当然的黑盒”。一旦某个被广泛共享的签名库、MPC 协议、随机数生成器或 ZK 证明实现存在缺陷，风险不会停留在单个仓库，而会沿着依赖链迅速波及大量钱包、托管机构、L2 与链上应用 [1–4](#sources-1)。即便上游维护者完全善意，高度集中的隐性依赖本身就是单点故障。

密码学安全从来不是一劳永逸的。历史已经反复证明，曾被长期信赖的哈希与公钥方案，会随着数学突破与算力演进逐步退化；面向未来，量子计算（Shor 算法）与 AI 辅助密码分析正在迫使整个行业提前规划后量子（PQC）与新型原语迁移 [5–8](#sources-2)。如果生态连“我们到底用了哪些算法、藏在哪些仓库和合约里”都说不清楚，任何应急响应与代际迁移都无从谈起。

传统软件行业正在借助密码学物料清单（CBOM）把隐性依赖显性化，但 Web3 跨链、多语言、链上与链下交织的复杂结构，仍缺少一套独立、可复现的公共图谱 [9–12](#sources-3)。**Crypto-cbom** 的使命，就是将仓库依赖扫描、源码与链上证据、协议官方声明汇入同一张可追溯图谱，帮助用户、开发者、研究者与机构看清底层密码学风险如何一步步传导到身边的链与应用。

---

## 我们做什么

### 追踪（Trace）
我们**追踪**系统真实使用的密码学实现。从固定提交的依赖清单、源码匹配、包可达性分析到链上字节码，持续还原项目实际依赖的加密库与算法原语，并将协议官方声明与代码事实交叉核对。

### 度量（Assess）
我们**度量**可比较的底层风险。基于参照故障树（IEC 61025）的公开失效情景模型，从量子（Q）、单点（S）、脆弱性（F）与覆盖度（C）四个维度输出 A–E 报告卡——好维度不抵消坏维度，让薄弱环节清晰可见。

### 预警与立标（Warn & Standardize）
我们**预警**中长期密码学演进风险，并与社区共建开放标准。围绕后量子迁移（PQC）与 AI / 数学前沿脆弱性建立持续追踪机制，同时提供面向 Web3 的开放数据模式与 CycloneDX CBOM 导出规范。

### 开放与共建（Open & Build）
我们**构建**开源工具与公共数据基础设施。不仅发布网页视图，更直接开放扫描流水线、DuckDB / SQLite 数据库快照、可插拔 SQL 透镜与本地只读 MCP 服务器，让所有人都能复现结果、接入工作流并参与共建。

---

## 独立性与可验证承诺

> **不要盲信我们的评级——请直接验证我们的证据。**

本项目由 [GCC](https://www.gccofficial.org/) 发起并支持，**不接受任何形式的付费改分或商业干预**。我们的代码采用 [Apache-2.0](LICENSE) 开源，数据集与分析快照采用 [CC BY-SA 4.0](LICENSE-DATA) 开放；所有评分权重常量（[data/kb/scoring.yaml](data/kb/scoring.yaml)）、检测规则、方法说明与底层证据路径均向公众公开。

我们同样公开自身扫描的边界与盲区——专门设立覆盖度分数（C）衡量置信度，并对仅公开 SDK 的项目作出明确标注。我们接受与被评估项目同等严格的审视，欢迎任何项目方、安全研究员与社区成员通过 [GitHub Issues / PR](https://github.com/TheLabLens/crypto-cbom/issues) 核查、挑战并共同改进这份图谱。

---

## 证据与来源（Sources）

### <a id="sources-1"></a>1–4 · 底层加密库、随机数、MPC 与 ZK 实现漏洞
1. **OpenSSL Heartbleed 漏洞（CVE-2014-0160）** — 广泛共享的底层加密库单点缺陷波及全球互联网基础设施（[NVD 公告](https://nvd.nist.gov/vuln/detail/CVE-2014-0160)）
2. **Zcash Sprout 伪造漏洞（CVE-2019-7167）** — 底层 ZK 证明系统实现缺陷可能允许在隐私池中无痕增发代币（[NVD 公告](https://nvd.nist.gov/vuln/detail/CVE-2019-7167)）
3. **Trail of Bits “Frozen Heart” 联合披露（2022）** — Fiat-Shamir 变换实现缺陷导致 PlonK、Bulletproofs、SnarkJS、Gnark 等多个主流 ZK 库可伪造证明（[Trail of Bits 报告](https://blog.trailofbits.com/2022/04/13/part-1-coordinated-disclosure-of-vulnerabilities-affecting-girault-bulletproofs-and-plonk/)）
4. **Fireblocks “BitForge”（CVE-2023-33241）与 Libbitcoin “Milk Sad”（CVE-2023-39910）（2023）** — GG18/GG20 MPC 协议缺失密码学校验波及十余家主流钱包与托管方；弱随机数生成器（32 位熵）导致用户私钥可被暴力破解（[CVE-2023-33241](https://nvd.nist.gov/vuln/detail/CVE-2023-33241) · [CVE-2023-39910](https://nvd.nist.gov/vuln/detail/CVE-2023-39910)）

### <a id="sources-2"></a>5–8 · 算法退化、数学突破与后量子迁移
5. **SHAttered：首个实用级 SHA-1 碰撞攻击（Google & CWI，2017）** — 证明曾广泛使用的哈希标准在工程上已被攻破，加速全行业淘汰 SHA-1（[SHAttered 官网](https://shattered.io/)）
6. **SIKE 后量子候选方案被经典计算机攻破（Castryck & Decru，2022）** — 进入 NIST 第四轮的同源密码方案在普通单核 CPU 上约一小时内被数学突破击穿，凸显算法多样性与密码敏捷性的必要性（[IACR ePrint 2022/975](https://eprint.iacr.org/2022/975)）
7. **NIST 发布首批后量子密码标准 FIPS 203 / 204 / 205（2024）** — 正式确立 ML-KEM、ML-DSA 与 SLH-DSA，推动从 RSA/ECDSA 等量子脆弱算法向后量子体系过渡（[NIST 官方发布](https://www.nist.gov/news-events/news/2024/08/nist-releases-first-3-finalized-post-quantum-encryption-standards)）
8. **NIST IR 8547 后量子迁移路线图** — 明确提出在 2030 年后弃用、2035 年后禁用受量子威胁的经典公钥密码算法（[NIST IR 8547](https://csrc.nist.gov/pubs/ir/8547/ipd)）

### <a id="sources-3"></a>9–12 · 依赖传导与密码学物料清单（CBOM）实践
9. **OWASP CycloneDX 密码学物料清单（CBOM）规范** — 将算法、密钥、证书与加密库纳入标准化软件物料清单，使密码学资产可盘点、可审计（[CycloneDX CBOM](https://cyclonedx.org/capabilities/cbom/)）
10. **CISA 后量子密码迁移准备指南** — 将建立完整的密码学资产与依赖清单列为应对量子与供应链风险的首要步骤（[CISA Post-Quantum Initiative](https://www.cisa.gov/quantum)）
11. **Crypto-cbom 官方声明与源码检测对照报告** — 实证扫描表明，协议文档声明与实际生产依赖/源码之间可能存在偏差，需要独立自动化核验（[claim_vs_detected.md](reports/claim_vs_detected.md)）
12. **Crypto-cbom 真实应用依赖传导案例（Aave V3 Ethereum 市场）** — 串联 DeFi 协议、储备资产、预言机、代码仓库与底层加密库的跨层传导链（[aave-ethereum-step3b.zh-CN.md](reports/expansion/aave-ethereum-step3b.zh-CN.md)）
