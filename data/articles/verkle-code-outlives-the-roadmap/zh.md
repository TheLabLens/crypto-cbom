## 路线图转了向

以太坊的状态树原计划从 Merkle Patricia 树换成 Verkle 树。Vitalik Buterin 在 2023-06-20 讨论跨二层读取时，仍把 Verkle 树当作下一步，只补了一句：等量子计算机成了问题，或者证明 Merkle 分支变得足够便宜，Verkle 树可以再原地换成二叉哈希树（[原文](https://vitalik.eth.limo/general/2023/06/20/deeperdive.html)）。

到 2024-05-09，他写 Verkle 树“不抗量子，对新一代 STARK 证明系统也不是最优”（[原文](https://vitalik.eth.limo/general/2024/05/09/multidim.html)）。2024-10-23 的 *The Verge* 把账算清楚了：

> Verkle trees are vulnerable to quantum computers, and so if we replace the current KECCAK Merkle Patricia tree with Verkle trees, we will later have to replace the trees again.

（[The Verge](https://vitalik.eth.limo/general/2024/10/23/futures4.html)）先换成 Verkle 树，以后还得再换一次，所以更合理的做法可能是跳过它。这是研究层面的判断，没有说已经定案。

## 代码先走了一步

路线图还在讨论，Verkle 的实现代码却早已进入很多项目的生产依赖。我们统计了两个 Go 库。

为 Verkle 树写的 IPA 承诺库 go-ipa，出现在 [36 个项目](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fcrate-crypto%2Fgo-ipa)的生产依赖里。按评分里的单点维度，其中 [29 个项目](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fcrate-crypto%2Fgo-ipa)的 IPA 承诺只有它这一个实现。Verkle 树本身的实现 go-verkle（ethereum 组织下的版本）出现在 [26 个项目](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fethereum%2Fgo-verkle)里，其中 [19 个](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fethereum%2Fgo-verkle)只靠它。

反直觉的地方在于上游。我们扫描的 go-ethereum 提交（`91bc0a9`）的 go.mod 里，go-ipa 和 go-verkle 都不在生产依赖中；而 Polygon 的 bor 和 Gnosis 维护的 go-ethereum 分叉，都把 go-ipa 写成了直接依赖（见 [Polygon](site:project/polygon) 和 [Gnosis](site:project/gnosis) 的项目报告，对照 [以太坊](site:project/ethereum)）。其余多数项目是间接引入：go.mod 把它标成别的模块所需要的依赖。也就是说，上游客户端里已经看不到的代码，仍留在它的分叉里，也留在其他还把它写在 go.mod 里的项目里。

放到以太坊专区看，[143 个项目](site:ethereum?tab=groups)里有 [24 个](site:ethereum?tab=concerns&concern=verkle-not-pq)的生产代码涉及 Verkle：承诺库、Bandersnatch 曲线，或者 Verkle 分叉开关与状态树的处理逻辑。其中二层网络占 [14 个](site:ethereum?tab=concerns&concern=verkle-not-pq)，前面提到的 Polygon 和 Gnosis 都在其中。这些项目大多是经由 go-ipa 依赖计入的；也有的是源码扫描在客户端分叉里发现了 Verkle 状态树代码，例如 Optimism 的 op-geth。证据强弱并不一样：Arbitrum 的客户端 Nitro 只因一行提到 Verkle 的注释和一处读取 `enableVerkleAtGenesis` 配置的检查而命中；Arbitrum、Arbitrum Nova、Deri Chain 和 Xai 这四条二层链都基于 Nitro，都是这样被计入的。

## 为什么这值得长期关注

密码学代码有一个不对称：采用它只需要一次升级，撤掉它却要每个下游各自动手。路线图放弃一条技术路线时，上游可以干净地删掉代码，下游的分叉和依赖它们的项目却没有同样的动力。时间一长，这些代码就成了没人主动维护、却仍在生产环境里的部分。

这里不是说 go-ipa 有漏洞。Vitalik 给出的理由是量子计算：Verkle 承诺建立在椭圆曲线离散对数上，量子计算机可以攻破它。今天没有公开的经典攻击。真正的问题是治理层面的：如果以太坊转向二叉哈希树，谁还会为那些仍然依赖它的分叉和项目更新这段代码？我们的数据没有维护者人数，也没有资助信息，所以回答不了这个问题，只能指出它在哪里。

这也说明了库级视图的用处。Vitalik 在讨论 rollup 阶段时希望数据方展示“证明系统实现”的成熟度，而不是整条 rollup 的（[原文](https://vitalik.eth.limo/general/2025/05/06/stages.html)）。同样的道理适用于路线图上的每一次转向：转向发生在规范里，后果落在具体的库和依赖它们的项目上。能列出这份名单，才能在需要迁移时知道从哪里开始。

## 数据看不到什么

- 间接依赖不等于代码被调用。go.mod 里出现一个模块，不能说明二进制里执行了它的 Verkle 逻辑。
- Go 的依赖清单不记录“谁引入了谁”，所以我们说不出每个项目是经由哪个模块拿到 go-ipa 的。
- 源码扫描的 Verkle 规则也会匹配分叉开关、配置项和注释，例如 Nitro 里的 `enableVerkleAtGenesis` 检查。这类命中说明代码知道 Verkle 这次分叉，不说明它带有承诺实现。
- 依赖的“生产”标记来自清单本身。Yearn 和 M0 的合约仓库在 yarn.lock 里记录了 `@nomicfoundation/ethereumjs-verkle` 和 `rust-verkle-wasm`，扫描没有拿到它们是否属于开发依赖的标记，所以按生产依赖计入，我们也看不出是哪个包把它们带进来的。
- “涉及”只表示生产代码里有这些原语或库，不等于存在漏洞。完整的名单和每条原文在 [Verkle 树这一条关注点](site:ethereum?tab=concerns&concern=verkle-not-pq)里。
