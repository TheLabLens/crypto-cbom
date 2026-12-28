## 一个值得认真问的问题

基金会、资助计划和赞助开源的公司常常会问：哪些公共的密码学代码值得资助或关注？在这个网站上，也在这篇文章里，"值得资助"指的是对公共代码和研究的支持，不是投资建议，也不评价任何代币或公司。

[资助者专区](site:funders)只用评分模型已经算出的数字来回答这个问题。一个项目如果在某个重要功能上只靠一个库，比如签名或密钥交换，评分程序就记下一个"单库事件"，并给出：如果这个事件不存在，项目的风险分会下降多少。这些值叫建模风险点，它度量的是模型认为可能失效的部分，不是谁观察到的实际损失。按库加总，[75 个库](site:funders?tab=libraries)、[291 个（库，项目）配对](site:funders?tab=libraries)一共承担 [1,891.6 建模风险点](site:funders?tab=libraries)。

排出来的结果，与其说是一份名库榜单，不如说是一张整个生态将来必须重建的东西的清单。

## 最关键的代码，正是迁移要淘汰的代码

在这些风险点里，[1,729.2 建模风险点](site:funders?tab=libraries)，也就是 [91.4%](site:funders?tab=libraries)，落在原语会被运行 Shor 算法的量子计算机攻破的配对上：椭圆曲线签名、椭圆曲线密钥交换、基于配对的承诺、RSA。作为对照，在我们数据里所有生产环境的库使用中，只有 [42.1%](site:funders?tab=libraries) 的（库，项目）配对涉及这类原语。前 10 个库承担了 [49.3%](site:funders?tab=libraries) 的建模风险点，而且每一个都实现了 Shor 可破的原语。

这里有一部分是模型自己决定的，应该直说。只有功能足够重要时，单库事件才会被计入；模型给签名、密钥交换和承诺的权重远高于哈希和对称加密。权重高的都是公钥功能，而这个生态里的公钥密码学几乎全是椭圆曲线和 RSA。所以这个高比例是把模型权重加起来的结果，不是关于这些库的独立发现。权重和理由写在[方法页](site:funders?tab=method)。

权重决定不了的，是哪些库排在最前面。这才是真正的发现。

## 榜上是谁

第一行是 `go-schnorrkel`，一个 sr25519 签名的 Go 实现。它承担 [139.5 建模风险点](site:funders?tab=libraries)：在 [20 个生产环境用户](site:funders?tab=libraries)里，有 [18 个项目](site:funders?tab=libraries)只靠它。几乎每个用它的项目，在那个功能上都没有第二个实现。

第二行和第七行是以太坊生态的 Verkle 代码：`go-ipa` 有 [132.2 建模风险点](site:funders?tab=libraries)，来自 [29 个](site:funders?tab=libraries)只靠它的项目；`go-verkle` 有 [85.9 建模风险点](site:funders?tab=libraries)，来自 [19 个](site:funders?tab=libraries)。Vitalik Buterin 在 [The Verge](https://vitalik.eth.limo/general/2024/10/23/futures4.html) 里写道：

> Verkle trees are vulnerable to quantum computers, and so if we replace the current KECCAK Merkle Patricia tree with Verkle trees, we will later have to replace the trees again.

（Verkle 树会被量子计算机攻破，所以如果把现在的 Keccak 默克尔-帕特里夏树换成 Verkle 树，以后还得再换一次。）这是他对路线图的判断，跟这两个库的质量无关。但它意味着：在我们数据里单库风险点最高的几个库中，有两个实现的是协议研究者自己都对前途打了问号的设计。[Verkle 那篇文章](site:articles/verkle-code-outlives-the-roadmap)追踪了这些代码落在哪些项目里。

前 10 个库里有 [5 个](site:funders?tab=libraries)是 Go 模块。Go 不记录上级包，所以对这几行，我们的数据看不出是哪个依赖把模块带进了项目。最能看懂这一行的人，也许是上一层某个包的维护者，而我们叫不出他们的名字。

大家都听说过的库反而排得靠后。`@noble/curves` 排在第 [13](site:funders?tab=libraries) 位，有 [41.3 建模风险点](site:funders?tab=libraries)，尽管它有 [139 个生产环境用户](site:funders?tab=libraries)。用得多和被单独依赖是两回事，[之前的一篇文章](site:articles/single-points-nobody-chose)解释了原因。

## 这不是停止维护它们的理由

很容易把这份排名读成"关键的库都过时了，可以不管"。这种读法是错的。Vitalik 在[路线图系列的第一篇](https://vitalik.eth.limo/general/2024/10/14/futures1.html)里描述了变化的规模：

> each piece of the Ethereum protocol that currently depends on elliptic curves will need to have some hash-based or otherwise quantum-resistant replacement.

（以太坊协议中目前依赖椭圆曲线的每个部分，都需要某种基于哈希或其他抗量子的替代方案。）这么大的替换要花好几年，而在这些年里，现在的代码照样运行、照样签名。迁移期间没人加固的单点仍然是单点，依赖它的项目在等待时没有任何退路。[关于抗量子代码的文章](site:articles/post-quantum-code-is-not-migration)说明了"有一些抗量子代码"离"迁移完成"还有多远。

这份排名真正支持的，是成对的资助。一半用来加固今天的单点：审查、模糊测试、常数时间检查、一个有时间的维护者。另一半用来给只靠它的项目修一条出路：同一功能的第二个实现，或者通往替代方案的代码路径。

## 下一轮集中已经在形成

第二半之所以要紧，是因为替代者很少。我们的数据里，有生产环境用户的抗量子库只有 [7 个](site:funders?tab=libraries)。其中最大的 `circl` 被 [19 个项目](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fcloudflare%2Fcircl)用在生产环境。评分程序也已经发现有项目在某个功能上只靠一个抗量子库：Stellar 只靠 ml-dsa 这个 crate，Tezos 只靠 libcrux-ml-dsa。这些行目前不计风险点，因为模型把抗量子代码当作信息记录；但它们和本文开头那些单点长得一模一样。

如果资助只跟着今天的排名走，那么项目多年以后要依赖的抗量子代码，一开始就会和它要替换的椭圆曲线代码一样，只有很少的人在维护。

## 数据看不到什么

这份排名是模型的度量，它看不到的东西，对决定钱往哪里去的人很重要。我们没有维护者人数，没有已有资助或企业支持的记录，没有审计历史，也没有安全公告。在 [75 个单点库](site:funders?tab=method)里，只有 [1 个](site:funders?tab=method)的上游仓库在我们的仓库列表里，有仓库地址的也只有 [33 个](site:funders?tab=method)，所以我们说不出其中任何一个有多活跃。评分程序每个项目每个维度只保存风险最高的几个事件，有 [2 个单库事件](site:funders?tab=method)在上限之外，所以这里的所有合计都是下限。

排名靠前的库也许已经有充足的资助。行动之前先去看一看。

## 长远来看

只花在今天单点上的钱，能争取时间，却换不来出路。只花在抗量子代码上的钱，修好的出路，依赖今天代码的项目未必来得及走上去。这份排名说明两半都需要，而第二半是人手更少的那一半。[研究方向](site:funders?tab=research)和[可信设置那篇文章](site:articles/trusted-setup-beyond-zk)在更上一层看同一个问题，那里的难题是数学而不是代码。[另一篇文章](site:articles/grades-measure-surface)解释了为什么这个专区给库排序，而不给项目排序。
