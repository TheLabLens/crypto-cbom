## 我们原以为会在哪里找到它

"可信设置"听起来像是零知识项目的细节。有些证明系统和承诺方案需要一次性生成的公共参数，参数由一场"仪式"产生，它们的安全性取决于这场仪式是否被诚实地完成。如果想知道谁依赖这类仪式，人们首先会去看 ZK 证明器和隐私协议。

数据告诉我们应该去看别处。本文属于[资助者专区](site:funders)，那里的"值得资助"指对公共代码和研究的支持，不是投资；本文看的是其中一个开放的研究问题：找到一种抗量子、无需可信设置、又适合分布式出块的方案来替换 KZG。协议研究者自己也说，目前还不知道有这样的候选方案。

## 谁带着可信设置事件

如果项目在重要功能上用了 KZG 承诺或 Groth16 证明（两者都需要可信设置），评分模型就会为它记一个脆弱性事件。带着这种事件的项目有 [100 个](site:funders?tab=research&direction=transparent-setup)。按类别分，[39 个是 L1](site:funders?tab=research&direction=transparent-setup)，[25 个是 L2](site:funders?tab=research&direction=transparent-setup)。我们原以为分量应该在 ZK 项目上，它们只占 [11 个](site:funders?tab=research&direction=transparent-setup)。

KZG 是大头：[74 个项目](site:funders?tab=research&direction=transparent-setup)带着 KZG 的设置事件，[34 个](site:funders?tab=research&direction=transparent-setup)带着 Groth16 的，少数项目两者都有。如果不限于评分程序认定的重要用途，而是数所有生产证据里出现其中任一方案的项目，则有 [148 个](site:funders?tab=research&direction=transparent-setup)。这些事件合计 [336.0 建模风险点](site:funders?tab=research&direction=transparent-setup)，在所有方向里排第三。

底下的配对曲线讲的是同一个故事。评分程序为"针对配对友好曲线（如 BN254、BLS12-381）的数域筛法攻击取得进展"设了一个原因事件，它覆盖 [125 个项目](site:funders?tab=research&direction=pairing-security)，其中 [52 个是 L1](site:funders?tab=research&direction=pairing-security)。

KZG 是怎样进入这些链的、每条链拿它做什么，我们不知道，也不做断言。很多项目是作为其他代码的依赖带着它的，而 Go 项目在我们的数据里不记录上级包。数据能说明的是：这个假设既压在证明系统下面，也同样压在基础层下面。

## 共享的仪式就是共享的假设

Vitalik Buterin 在[讲解可信设置的文章](https://vitalik.eth.limo/general/2022/03/14/trustedsetup.html)里描述了它的信任模型：

> Everyone using Zcash at that point was effectively trusting that at least one of the six participants was honest. More modern protocols usually use the powers-of-tau setup, which has a 1-of-N trust model

（当时使用 Zcash 的每个人，实际上都在相信六个参与者里至少有一个是诚实的。较新的协议通常使用 powers-of-tau 设置，它的信任模型是 1-of-N。）1-of-N 的仪式是很划算的安排：众多参与者里只要有一个诚实就够了。但这个安排由每一个使用仪式输出的项目共同承担。输出在很多代码库里被复用，假设也就被复用，假设一旦失效的后果也一样。这些都不意味着哪一场仪式出过问题；它只说明这个假设很普遍，而普遍的假设就是普遍需要关注的地方。

同一篇文章在列举这个领域可能的几种走向时，还提到一种更进一步的可能性：量子计算机可能让一切基于椭圆曲线的东西都不再可行，到时候只剩下无需可信设置的哈希型协议可用。KZG 和 Groth16 都建立在配对友好的椭圆曲线上，所以这种可能性和共享仪式的假设指向同一个方向。

## 替代方案仍然是研究问题

在 [The Surge](https://vitalik.eth.limo/general/2024/10/17/futures2.html) 里，Vitalik 直说了现状：

> We also want to eventually migrate away from KZG to a quantum-resistant, trusted-setup-free alternative. Currently, we do not know of candidates that are friendly to distributed block building.

（我们最终也想从 KZG 迁移到一种抗量子、无需可信设置的替代方案。目前我们还不知道有哪个候选方案适合分布式出块。）这正是它和[研究方向页](site:funders?tab=research)上多数其他方向的区别。淘汰 SHA-1 或 MD5 是工程问题：替代品已经有了，要做的是找到用处、换掉它们。而找到一种抗量子、无需可信设置、又适合分布式出块的 KZG 替代方案，是协议研究者自己都说还解决不了的问题。

明显的候选是哈希型证明系统：STARK、它底下的 FRI 承诺，以及较新的 FRI 类方案 Basefold 和 WHIR。已经有 [34 个项目](site:funders?tab=research&direction=proof-soundness)在生产环境用了这四种中的至少一种。我们的目录把这些原语的抗量子性全部评为"未知"，评分模型对它们也没有事件，所以它们不计风险点。这不是正面或反面的结论。它意味着：最可能的继任者在实际部署参数下有多安全，我们评不出来，而把它评出来本身就是研究。

## 什么值得持续支持

由此得出两类工作，都值得资助。

第一类是哈希型证明的密码分析和可靠性研究：在项目实际使用的域大小和参数下它们有多可靠，它们的实现会怎样出错。[以太坊专区](site:ethereum?tab=concerns&concern=proof-system-bugs)汇集了 Vitalik 关于证明系统漏洞的关切，那是同一个问题在实践上的一面。

第二类是让无需可信设置的替代方案在基础层上可用：适合分布式出块的承诺方案，证明要足够小、足够快，能在 KZG 今天所在的位置替换它。[KZG 的关切页](site:ethereum?tab=concerns&concern=kzg-replacement)和 [AI 与数学页](site:ai-math)跟踪着数学这一面。

这两类工作都不短，也都不会表现为某一个可以赞助的库，所以很容易资助不足。

## 长远来看

在研究方向页上，按建模风险点算，这个方向排第三，前面是抗量子签名和配对曲线安全，而它的解决办法仍然是研究，不是工程。工程可以在答案出现以后排期；研究必须在没人知道能否成功之前就得到支持，而且必须在需要它的代码写出来之前就开始。[单点库那篇文章](site:articles/maintaining-what-migration-replaces)在下一层、也就是代码层面讲了同样的道理；[储备证明那篇文章](site:articles/proof-of-reserves-trade-offs)展示了交易所自己代码里的一个 Groth16 设置。
