## 同一件事，几乎相反的做法
储备证明要回答两个问题：交易所欠用户多少，以及它手里是否至少有这么多。我们数据里的 [6 家中心化交易所中有 4 家](site:cex)公开了这部分代码，分布在 [5 个仓库](site:cex)里。把它们放在一起看，负债这一侧（也就是对用户余额做承诺的部分）的做法几乎是相反的。

Bybit 和 Bitget 用 SHA-256 做普通的 Merkle 树，声明里直接引用了代码；仓库扫描在两家都只找到 [0 个 Shor 可破的原语](site:cex?tab=reserves)。Binance 用 zk-SNARK 证明它的树：BN254 曲线上的 Groth16，账户承诺用 Poseidon 哈希。这个仓库里有 [4 个 Shor 可破原语](site:cex?tab=reserves)、[1 个需要可信设置](site:cex?tab=reserves)（就是 Groth16 本身），还有 [2 个量子状态在我们目录里记为“未评估”](site:cex?tab=reserves)。OKX 的第二版在 Plonky2 证明里构造 Merkle 求和树，同样用 Poseidon；扫描在那里找到 [0 个 Shor 可破原语](site:cex?tab=reserves)、[0 个需要可信设置的原语](site:cex?tab=reserves)，以及 [3 个未评估的原语](site:cex?tab=reserves)。

这些都不说明哪一份证明被攻破了。它说明的是：四个团队解决同一个问题，选了不同的密码学假设，而这些假设的未来并不相同。

## 普通的树漏掉了什么
Vitalik Buterin 在讨论交易所偿付能力的文章里解释过，最简单的版本为什么不够（[原文](https://vitalik.eth.limo/general/2022/11/19/proof_of_solvency.html)）。如果每个叶子是一笔余额、根节点承诺总额，不诚实的交易所仍然可以加一个余额为负的假账户，把负债总额压下去：

> One important subtlety of the scheme is the possibility of negative balances

办法是让树的每个节点都带上求和，负数叶子就没法悄悄抵掉真实余额：

> this is the reason why we specifically need a Merkle sum tree and not a regular Merkle tree.

零知识证明再往前一步，解决隐私：交易所不必把相邻节点交给每个用户，而是直接证明这些约束成立：

> The simplest thing that we can do is put all users' deposits into a Merkle tree (or, even simpler, a KZG commitment), and use a ZK-SNARK to prove that all balances in the tree are non-negative and add up to some claimed value.

我们的数据记录了每个仓库用的是哪种哈希、哪种证明系统，但没有记录一棵树是否对余额求和，所以本文不对 Bybit 和 Bitget 的树在这一点上下任何判断。OKX 的声明说它 v2 的树是求和树，这是声明原文的说法，可以在[储备证明标签页](site:cex?tab=reserves)看到。

## 可信设置握在证明者手里
Groth16 这类基于配对的 SNARK 需要一次性的可信设置仪式，谁留下了仪式里的秘密，谁就能伪造证明。在大多数应用里，这是第三方对用户构成的风险。可在储备证明里，伪造证明的受益者正是交易所自己，也就是发布证明的那一方。因此，“设置是谁做的、有多少相互独立的人参与”这个问题，在这里比几乎任何地方都更要紧。我们的数据没有记录 Binance 这个电路的设置由谁完成。这是读者应该去问交易所的问题，我们回答不了。

## 被截短的哈希
Bitget 的声明引用了构造每个节点的那行代码：SHA-256 的输出只取前 16 个十六进制字符，也就是 64 位。对 64 位的值找碰撞，生日界大约是 2^32 次哈希计算，普通硬件就做得到。碰撞能不能被拿来做有用的事，取决于这棵树如何把叶子和用户、和求和绑定在一起，这一点我们没有分析。我们写出这个长度，是因为代码原文里就是这样，而不是因为发现了漏洞。

## 便宜的一半，和难的一半
负债证明在发布时就被核对了。将来出现的量子计算机改变不了用户上个月已经核对过的结果，它只能威胁之后发布的证明。所以换掉哈希或证明系统，是交易所密码学里最便宜的迁移；在 Bybit、Bitget 和 OKX v2 的代码里，扫描已经找不到 Shor 可破的原语。

资产这一侧就不同了。OKX 较早的那个仓库承担资产证明：它的 [README](https://github.com/okx/proof-of-reserves)（2026-12-28 查看）介绍了一个工具，用来验证 OKX 用每个公开地址签过的一条消息。这个仓库里有 [11 个 Shor 可破原语](site:cex?tab=reserves)，原因很直接：要证明自己控制某个地址，就得用掌管储备的那些密钥去签名，而且储备在哪些链上，就要在哪些链上签。Vitalik 也指出，对密钥放在多方计算后面的交易所来说，这件事代价不小（[原文](https://vitalik.eth.limo/general/2022/11/19/proof_of_solvency.html)）：

> Given this kind of setup, making even a single extra message to prove control of an address is an expensive operation!

这些密钥不是换一棵树就能迁移的。只有链改变账户的验证方式、背后的托管系统跟着改，它们才会动。这是[另一篇文章](site:articles/threshold-keys-quantum-clock)要讲的事。

## 什么值得长期投入
透明的、基于哈希的证明系统，能同时去掉负债一侧的可信设置假设和 Shor 暴露。可它们依赖的原语，FRI、PLONK 式的算术化、Poseidon 这类代数哈希，恰恰是我们目录里量子安全性仍记为“未评估”的那几种。这不是对它们的否定，而是标出一个研究空白：如果这些原语在量子攻击下有细致、公开的分析，交易所就能选一种长期站得住的负债证明，而不只是“看起来可以”。以太坊专区也把同一篇文章对应到了我们的数据，见[储备证明这一条关注点](site:ethereum?tab=concerns&concern=proof-of-solvency)。

## 数据看不到的
- 这些证明的审计结果，以及公开代码是否就是生成某一份报告的代码。
- 资产核对的链下部分：哪些地址被计入、某个区块高度的余额如何读取。
- Kraken 和 Coinbase 的储备报告：我们没有它们的储备证明仓库。
- 一棵树是否对余额求和，声明以外的情况都不知道。

完整的表格和每条声明的代码原文在[交易所与托管页面](site:cex?tab=reserves)；原语的量子状态如何评定，见[方法页](site:method)。
