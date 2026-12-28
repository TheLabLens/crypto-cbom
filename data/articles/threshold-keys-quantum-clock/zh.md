## 密钥拆开了，风险没有拆开
托管靠门限签名运转。一把私钥被切成若干分片，交给不同的机器或不同的人保管，签名时要足够多的分片一起参与，任何一台设备都拿不到完整的私钥。我们交易所与托管专区的 [10 家机构](site:cex?tab=quantum)里，有 [4 家](site:cex?tab=threshold)公开了门限签名代码，相关的人工核对声明共 [7 条](site:cex?tab=threshold)：OKX 的两方 ECDSA 与 Ed25519 库，Coinbase 的多方 ECDSA 和两方 EdDSA，Fireblocks 的 CMP 与 FROST 实现，以及 BitGo 基于 secp256k1 的 DKLs 密钥分片。

Vitalik Buterin 解释过交易所为什么要这么麻烦（[原文](https://vitalik.eth.limo/general/2022/11/19/proof_of_solvency.html)）：

> Because of the high values at stake, the security protocols used by exchanges are crazier still, and often involve using multi-party computation between several devices to further reduce the chance of a hack against a single device compromising a key.

门限签名防的正是这一类威胁：一台被偷的笔记本、一台被攻破的服务器、一个内部人员。但这七条声明最后都落到同一个地方。协议在分片持有者之间运行，产出的是一个普通的 ECDSA 或 EdDSA 签名，链像验证其他签名一样验证它。这正是它的好处：托管机构采用门限签名，链上什么都不用改。

## 链看到的是什么
这也是为什么密钥拆开了，量子风险却没有拆开。运行 Shor 算法的量子计算机攻击的是公钥，而公钥在链上完整可见；它算出的私钥，就跟从来没被拆分过一样。分片有几份、保管得多仔细，到那一刻都不再重要。

出路在链那一边，而不在托管机构这一边。Vitalik 在讨论 Splurge 的文章中关于账户抽象的部分里把起点说得很清楚（[原文](https://vitalik.eth.limo/general/2024/10/29/futures6.html)）：

> Today, a transaction can only be verified in one way: ECDSA signatures. Originally, account abstraction was meant to expand beyond this, and allow an account's verification logic to be arbitrary EVM code.

他也明确说了多方计算能走多远：

> while some challenges (especially the "convenience" challenges) can be solved with incremental techniques such as multi-party computation or EIP-7702, the bulk of the security goals that motivated the original account abstraction proposal can only be solved by going back and solving the original problem: allowing smart contract code to control transaction verification.

他并没有说门限方案永远不可能抗量子。他说的是，那些安全目标需要改变交易的验证方式，而这是协议层面的决定。

## 链先动
我们的数据已经显示出先后顺序。今天已有 [7 条链](site:cex?tab=quantum)的节点客户端里带着抗量子签名代码；在十家交易所和托管机构的代码里，我们的原语目录认出的是 [0](site:cex?tab=quantum)。只看参数最小的那一档 ML-DSA，它出现在 [7 条链](site:cex?tab=keys)的节点代码里，在机构这边是 [0 家](site:cex?tab=keys)。其中一条链是 OKX 构建的 X Layer，而 OKX 自己被扫描到的代码里一个也没有；X Layer 的 ML-DSA 来自 libcrux-ml-dsa，它属于 Cryspen 的形式化验证密码库，过去的一个缺陷出在没有完成证明的底层代码里，[之前的文章](site:articles/post-quantum-code-is-not-migration)讨论过它。

节点代码不等于账户规则：一条链带着 ML-DSA，未必已经允许账户用它签名。但一旦某条链真的切换，所有在这条链上保管资产的托管系统，都需要这个新方案的门限版本，要实现、要审计、要在分片持有者之间跑起来。托管机构通常同时支持很多条链，每多一条链切换，这份工作就多一份。

## 依赖扫描能看到这一层的多少
很少，而这本身就是一个发现。我们的原语目录只列了 [2 种门限原语](site:cex?tab=threshold)：GG20 和 FROST。托管机构实际点名的协议，CMP、DKLs 和 Lindell 17，在目录里没有条目，都按普通 ECDSA 计。专区里有 [2 个仓库](site:cex)已不活跃、没有扫描，其中一个就是 OKX 的门限签名库。整个数据集中 GG20 的唯一证据，是 Coinbase 已归档的 Go 库 kryptology：它出现在 [9 个项目](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fcoinbase%2Fkryptology)的 `go.sum` 里，其中直接声明它的是 [0 个](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fcoinbase%2Fkryptology)。Go 不记录模块是被哪个包引入的，所以我们无法判断这些项目是否真的编译了这段代码，本文也不说它们在用 GG20。[GG20 的原语页](site:primitive/gg20)数到的同样是 [9 个](site:primitive/gg20)。

在门限代码被扫描到的地方，结果和声明一致。Coinbase 的 cb-mpc 扫出 [25 个原语，其中 12 个 Shor 可破](site:cex?tab=threshold)；Fireblocks 的 mpc-lib 扫出 [15 个，其中 9 个 Shor 可破](site:cex?tab=threshold)。cb-mpc 里还有 ML-KEM，这让 Coinbase 成为专区里唯一的 [1 家](site:cex?tab=quantum)带目录认出的抗量子代码的机构。不过 ML-KEM 是密钥交换，不是签名；Coinbase 的量子分 Q 仍是 [30.0](site:project/coinbase)，停在之前那篇文章解释过的上限。

盲点也会朝另一个方向偏。Anchorage 公开了一个 SQIsign 的 Rust 实现，这是一种抗量子签名方案。我们的目录里没有 SQIsign，扫描只看到它周围的哈希、对称加密、BIP-32 和 secp256k1 代码；[量子标签页](site:cex?tab=quantum)把它列为已知盲点，而没有手工改动 Anchorage 的状态。

## 什么值得长期投入
两件事。第一，是托管机构能在生产中运行的抗量子门限签名：针对各条链正在采用的签名家族，把方案、实现和审计都做出来。我们的目录里一个都没有，所以我们说不出数据里有没有项目已经走到这一步。第二，是能看见这一层的工具。如果扫描器认得门限协议本身，而不只是协议下面的那条曲线，“哪些托管机构依赖哪种协议”就能从猜测变成数据。

Vitalik 对 MPC 的另一条批评在这里也值得记住，因为它关乎时间，而不是量子计算机（[原文](https://vitalik.eth.limo/general/2023/06/09/three_transitions.html)）：

> This kind of social recovery via MPC is not a sufficient solution for wallets, because it means that not only current guardians but also previous guardians could collude to steal your assets, which is an unacceptably high risk.

旧的分片不会自己过期。一次重新分发密钥的迁移，也是让旧分片退役的机会；而托管机构是否轮换分片，没有哪个公开仓库能告诉我们。

## 数据看不到的
- 不公开的托管代码：HSM、策略引擎和签名服务。
- 生产环境跑的是哪个协议版本，分片多久轮换一次。
- 目录没有列出的任何门限协议，包括抗量子的门限协议。

每个数字背后的表格都在[门限签名标签页](site:cex?tab=threshold)；同一批机构的储备证明一侧，见[另一篇文章](site:articles/proof-of-reserves-trade-offs)。以太坊专区把相关的关注点对应到了项目：[账户签名抗量子](site:ethereum?tab=concerns&concern=pq-account-signatures)和[基于 MPC 的社交恢复](site:ethereum?tab=concerns&concern=mpc-recovery)。
