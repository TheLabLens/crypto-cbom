## 抗量子代码已经来了

量子计算机还没有到来，抗量子代码已经先进了不少项目。在我们的数据里，依赖 Shor 可破原语（椭圆曲线、配对、RSA）的项目中，有 [39 个](site:quantum?state=exposed_pq)已经在生产代码里带着抗量子算法，另有 [226 个](site:quantum?state=exposed_pq)还没有，只有 [15 个项目](site:quantum?state=exposed_pq)完全不用 Shor 可破的原语。

更进一步的有 [13 个项目](site:quantum?state=exposed_pq)：评分发现它们把抗量子算法和经典算法用在同一个功能里，比如同一处签名逻辑。名单是 Algorand、Aptos、Coinbase、CosmosHub、Dash、Dogecoin、Ledger、Near、Stellar、Sui、Tacit、Tezos 和 Trezor。

我们原本以为，这些项目的量子风险分应该低一些。结果不是这样。

## 量子风险几乎没动

在[那 39 个项目](site:quantum?state=exposed_pq)里，有 [38 个](site:quantum?state=exposed_pq)的量子维度 Q 是 29 或 30，而 Q 的上限是 30。唯一的例外是一个只扫描了 SDK 的项目。

原因在模型里。量子维度模拟的是一个共同事件：足够强的量子计算机出现，所有 Shor 可破的原语同时失效。`lambda_quantum = 0.30` 是我们给这个事件的规划概率，所以 Q 的上限是 30。每个功能（例如“协议层的签名”“钱包里的密钥交换”）有自己的损失，模型把各功能的损失合并成一个数。只要还有一个关键功能完全暴露，合并后的损失就接近满额。

抗量子代码能做的，是在它所在的那个功能里把量子损失减半（`pq_mitigation = 0.5`，见[方法](site:method)）。别的功能不受影响。一个大型代码库通常在协议、节点、钱包、SDK 等多个位置都用到 ECDSA 或 BLS，只在其中一处加上抗量子算法，合并后的数字几乎不变。

Ledger 是一个干净的例子。它的风险分 R 是 [29.6](site:project/ledger)，量子 Q 也是 [29.6](site:project/ledger)，单库 S 和脆弱性 F 都是 [0.0](site:project/ledger)。它被建模的风险全部来自量子事件，而它已经带着抗量子代码。

## 评级低是别的原因

再看评级。[那 39 个项目](site:quantum?state=exposed_pq)里，有 [14 个 D、7 个 E](site:quantum?state=exposed_pq)；[同一功能的 13 个](site:quantum?state=exposed_pq)里，有 [5 个 D、4 个 E](site:quantum?state=exposed_pq)。这并不说明抗量子代码让项目变差。这些项目多半是 L1 链，它们的 Q 都贴着上限，评级是由单库（S）和脆弱性（F）两个维度拉开的。

Tezos 的风险分 R 是 [63.5](site:project/tezos)，评级 E。其中量子 Q 是 [29.7](site:project/tezos)，和别人一样贴着上限；把它拉到 E 的是单库 S [17.9](site:project/tezos) 和脆弱性 F [36.8](site:project/tezos)。它在抗量子上走得比多数项目远，评级却说的是另一件事。

## 抗量子代码大多是顺带进来的

这些抗量子代码从哪里来？ML-KEM 出现在 [30 个项目](site:primitive/ml-kem)里，其中 Cloudflare 的 Go 密码库 circl 一个就带进了 [19 个](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fcloudflare%2Fcircl)，直接声明它的项目是 [0 个](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fcloudflare%2Fcircl)。多数项目的 ML-KEM 是某个依赖顺带引入的，不是项目自己的迁移决定。

专门实现 ML-DSA 签名的包，版本都还在 1.0 之前：fips204 最高 [0.5.0](site:library/pkg%3Acargo%2Ffips204)，libcrux-ml-dsa 最高 [0.0.12](site:library/pkg%3Acargo%2Flibcrux-ml-dsa)，ml-dsa 最高 [0.1.2](site:library/pkg%3Acargo%2Fml-dsa)，@noble/post-quantum 最高 [0.7.1](site:library/pkg%3Anpm%2F%2540noble%2Fpost-quantum)。版本号低是成熟度的信号，不是缺陷。

libcrux-ml-dsa 很能说明问题。它属于 Cryspen 的形式化验证密码库，在我们的数据里有 [2 个项目](site:library/pkg%3Acargo%2Flibcrux-ml-dsa)使用：Tezos 用 0.0.5，X Layer 用 [0.0.12](site:library/pkg%3Acargo%2Flibcrux-ml-dsa)。Vitalik 在讨论形式化验证的文章里引用了 Nadim Kobeissi 对 Filippo Valsorda 所报告缺陷的描述：libcrux-ml-dsa 的 v0.0.3 曾“在不同平台上、给定相同的确定性输入，生成不同的公钥和签名”，问题出在一段没有完成证明的底层代码里（[原文](https://vitalik.eth.limo/general/2026/05/18/fv.html)）。这两个项目用的都是更新的版本，不受那个问题影响。Vitalik 从这类事件里归纳出的第一类情况是：

> Situations where only part of the code is being verified (because verifying the rest is too hard), and it turns out that the non-verified code is more buggy (and in more critical ways) than the author imagined

数据里这条关注点的完整情况见[以太坊专区](site:ethereum?tab=concerns&concern=verified-code-gaps)。

## 真正难的是账户签名

在模型里，风险只有在经典算法离开那个关键功能时才会下降。最难离开的是账户签名。Vitalik 在谈账户抽象时说，今天的交易只能用 ECDSA 签名验证，而抗量子是必须放宽这个限制的理由之一（[原文](https://vitalik.eth.limo/general/2024/10/29/futures6.html)）。在我们的以太坊专区里，这条关注点涉及 [19 个项目](site:ethereum?tab=concerns&concern=pq-account-signatures)。而且要换掉的不只是协议里的那一处：一个项目里往往有好几份 secp256k1 代码，[另一篇文章](site:articles/many-implementations-one-curve)数过它们。

所以值得长期投入的，一是让账户和共识真正去掉经典签名的那条路径，包括账户抽象和协议层的签名替换；二是把少数会被所有人共用的抗量子库做扎实，让它们走到稳定版本、经得起审计。再多一个项目“带着”抗量子代码，本身不会让量子风险下降。

## 数据看不到的

- 抗量子代码是否在签名路径上可达，我们看不到。测试和文档大多被扫描范围排除了，但构建范围里的命中仍然存在；“同一功能”要求的是确认过的使用。
- circl 的 ML-KEM 是否真的被调用，还是只是被链接进来，我们不知道。Go 没有调用数据。
- 硬件钱包的闭源部分不在扫描范围内。
- 版本低于 1.0 不是漏洞。本文不认为这里提到的任何库不安全。
