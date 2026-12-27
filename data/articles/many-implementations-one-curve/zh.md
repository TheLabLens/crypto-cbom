## 我们原本在找单点

讨论密码学依赖的风险，人们最先想到的通常是单点：很多项目都靠同一个库，这个库一出问题，所有人一起出问题。这种情况确实存在，[另一篇文章](site:articles/single-points-nobody-chose)专门写了它。可是轮到用得最多的签名曲线，数据给出的是相反的画面。

在我们扫描的项目里，有 [260 个项目](site:primitive/ecdsa-secp256k1)在生产代码中使用 secp256k1 上的 ECDSA，也就是比特币和以太坊账户签名用的那条曲线。其中 [248 个](site:primitive/ecdsa-secp256k1)至少通过一个依赖包使用它。把每个项目里声明实现了这个原语的包数一数，中位数是 [9 个](site:primitive/ecdsa-secp256k1)，有 [115 个项目](site:primitive/ecdsa-secp256k1)达到 10 个或更多。

## 包不等于实现

这些包里有不少只是封装。`@ethersproject/signing-key` 自己不做曲线运算，它把这件事交给 `elliptic`。我们的规则是：如果某个已扫描的锁文件显示一个包为同一原语引入了另一个加密包，它就算这个原语的封装包。去掉封装包，剩下的才算实现。这条规则只认得锁文件暴露出来的封装，所以口径偏宽。OpenZeppelin 的 `ECDSA`、solady 这类 Solidity 库通过以太坊的 `ecrecover` 预编译恢复签名者，自己同样不做曲线运算，却都算作实现；`coincurve` 这样的绑定包，以及 `@cosmjs/amino` 这类没有记录到锁文件关系、把工作交给别的库的包，也算作实现。所以下面的实现数，更准确的读法是“项目里处理 secp256k1 签名的地方有几处”，它是独立曲线代码数量的上限。

按这个口径，每个项目的实现数中位数是 [4 份](site:primitive/ecdsa-secp256k1)。[174 个项目](site:primitive/ecdsa-secp256k1)有 3 份或更多，只有 [23 个项目](site:primitive/ecdsa-secp256k1)恰好只有一份。作为对照，ed25519 的中位数是 [4 个包、2 份实现](site:primitive/ed25519)。SHA-256 更高，是 [10 个包、6 份实现](site:primitive/sha-256)，不过哈希函数本来就到处都有，这在意料之中。一条签名曲线按我们的计数也接近这个程度，就少见得多了。这个计数对 secp256k1 尤其偏高，因为它把 Solidity 里包装 ecrecover 的库也算作实现，所以它和 SHA-256 的真实差距比这两个中位数显示的更大；即使打了这个折扣，一条签名曲线背着这么多份代码仍然不寻常。

具体到一个项目。Near 有 [9 个包、5 份实现](site:primitive/ecdsa-secp256k1)：Rust 这边是 `k256`、`libsecp256k1-core`、`parity-secp256k1` 和 `secp256k1-sys`，JavaScript 这边是 `@noble/curves`。包最多的是 Pyth Network，[38 个包，其中 12 份算实现](site:primitive/ecdsa-secp256k1)。实现最多的是跨链桥 Portal，有 [13 份](site:primitive/ecdsa-secp256k1)，里面包括同一个 Go 模块的两个主版本 `dcrec/secp256k1/v2` 和 `dcrec/secp256k1/v4`。

## 旧主版本带着旧的曲线库

这么多份是怎么来的？看 JavaScript 生态最清楚。

ethers 在 [131 个项目](site:library/pkg%3Anpm%2Fethers)的生产依赖里。其中 [84 个项目](site:library/pkg%3Anpm%2Fethers)同时带着两个以上主版本，[23 个项目](site:library/pkg%3Anpm%2Fethers) v4、v5、v6 三个都有。不同主版本用的是不同的曲线库。v5 拆成了一组 `@ethersproject/*` 包，签名部分 `@ethersproject/signing-key` 出现在 [118 个项目](site:library/pkg%3Anpm%2F%2540ethersproject%2Fsigning-key)里，版本号全是 v5。锁文件显示它在 [66 个项目](site:builders?tab=impact&lib=pkg%3Anpm%2Felliptic)里引入 `elliptic`。v6 换成了 `@noble/curves`，ethers 在 [48 个项目](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540noble%2Fcurves)里直接引入它。ethers 自己直接引入 `elliptic` 的也还有 [18 个项目](site:builders?tab=impact&lib=pkg%3Anpm%2Felliptic)。另一条路是 npm 上名为 `secp256k1` 的包，它在 [53 个项目](site:builders?tab=impact&lib=pkg%3Anpm%2Felliptic)里引入 `elliptic`。

结果是新旧两套曲线代码在同一批项目里并存。`@noble/curves` 在 [139 个项目](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540noble%2Fcurves)里，其中 [30 个](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540noble%2Fcurves)是项目自己直接声明的。`elliptic` 在 [137 个项目](site:builders?tab=impact&lib=pkg%3Anpm%2Felliptic)里，直接声明的只有 [7 个](site:builders?tab=impact&lib=pkg%3Anpm%2Felliptic)。`elliptic` 依赖的 `hash.js` 出现在 [138 个项目](site:builders?tab=impact&lib=pkg%3Anpm%2Fhash.js)里，直接声明它的只有 [1 个](site:builders?tab=impact&lib=pkg%3Anpm%2Fhash.js)。几乎没有人主动选它。锁文件里，把它带进来的主要是 `elliptic`、`hmac-drbg` 和 v5 的 `@ethersproject/*` 包。

## 多几份不等于更安全

以太坊重视客户端多样性，是因为每个节点只跑一个客户端：一个客户端出了缺陷，跑其他客户端的节点仍按规则运行，整条链不会跟着出错。同一个项目里的几份曲线实现不是这样工作的。它们不投票，也不互相校验，各自服务于不同的代码路径，比如钱包连接走一份，交易签名走另一份，脚本工具再走一份。任何一份出错，都会落在用到它的那条路径上。份数多，意味着要审计、要升级的面更大，而不是多了一层保护。

这在长期迁移时最明显。Vitalik 在讨论账户抽象时写道：

> Today, a transaction can only be verified in one way: ECDSA signatures.

他认为抗量子是账户验证必须放宽的理由之一（[原文](https://vitalik.eth.limo/general/2024/10/29/futures6.html)）。在我们的以太坊专区里，这条关注点涉及 [19 个项目](site:ethereum?tab=concerns&concern=pq-account-signatures)。真到了换签名方案的时候，要改的不只是协议，还有每个项目里每一处签署或验证 secp256k1 签名的代码：按我们的口径[中位数 4 份](site:primitive/ecdsa-secp256k1)，旧主版本带进来的那几份、通过预编译验证 ECDSA 的合约也在内。

所以值得长期投入的，是少数被大家共用的核心实现，以及把旧主版本从依赖树里清出去的工作，而不是再多一层封装。每清掉一个旧主版本，就少一份将来要迁移的代码。

## 数据看不到的

- 清单里出现一个包，不等于它的代码在运行。我们统计的是生产范围的依赖声明，不是调用。
- 封装包的规则是全局的：只要某个锁文件显示它为同一原语引入了别的包，它在所有项目里都算封装包。
- 没有锁文件关系指向其他加密包的包都算作实现。这包括基于 `ecrecover` 预编译的 Solidity ECDSA 库（如 OpenZeppelin 的，在这些项目里很常见），也包括 `coincurve`、`@cosmjs/amino` 这样的绑定或适配包。因此实现数是独立曲线代码数量的上限。
- Go 清单不记录父子关系，Go 的封装包识别不到，所以 Go 项目的实现数偏高。包数也不等于独立代码库：有的绑定包内嵌同一份 C 库，我们的数据没有记录这种关系。
- 版本号里混着清单里的版本范围和锁文件解析出的版本。
- 我们没有维护状态、审计或安全通告数据。本文不认为 `elliptic` 或任何一个包不安全，只说明它们有多少份、从哪里来。各页的完整列表见 [ECDSA secp256k1](site:primitive/ecdsa-secp256k1) 的实现表。
