## 单点在哪里

一个项目的某个功能如果只有一个库在实现，这个库一旦出缺陷或停止维护，项目内部就没有别的实现可以顶上。我们的评分把这叫作“单独依赖”：在某个位置用来签名、密钥交换、证明或哈希的原语，只有这一个库提供。

按这个定义，数据里有 [75 个库](site:builders?tab=single)被至少一个项目单独依赖，[162 个项目](site:builders?tab=single)至少单独依赖一个库。把“哪个库、哪个项目”配成对，一共是 [291 对](site:builders?tab=single)。

直觉上，单点应该集中在最热门的库上：用的人越多，影响越大。数据并不支持这个直觉。

## 热门库几乎从不被单独依赖

把加密库按生产环境的使用者数排序，用户最多的 10 个库是 `@noble/hashes`、`@noble/curves`、`hash.js`、`hmac-drbg`、`elliptic`、`aes-js`、`ethers`、`js-sha3`、`@scure/bip32` 和 `@scure/bip39`。全部单独依赖里，它们一共只占 [7 对](site:builders?tab=impact)，全部来自 `@noble/curves` 和 `elliptic`。排第一的 `@noble/hashes` 在 [155 个项目](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540noble%2Fhashes)里，被单独依赖的次数是 [0](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540noble%2Fhashes)。

原因不难理解。热门库提供的是到处都有的原语，比如 SHA-256、Keccak 和 secp256k1。用到它们的项目往往同时带着别的实现，[另一篇文章](site:articles/many-implementations-one-curve)写的就是这种冗余。冗余有它的成本，但至少不是单点。

## 单点在窄库里，而且常常没人选过它

被单独依赖的，多是用途很窄的库。有 [26 个库](site:builders?tab=single)被至少一半的使用者单独依赖。按单独依赖它的项目数排，前四名都在其中：Verkle 相关的 `go-ipa` 和 `go-verkle`（[另一篇文章](site:articles/verkle-code-outlives-the-roadmap)写过它们），以及下面两个更不起眼的库。

`@stablelib/x25519` 做的是 X25519 密钥交换。它出现在 [21 个项目](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540stablelib%2Fx25519)的生产依赖里，其中 [17 个](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540stablelib%2Fx25519)只靠它做这件事，而直接声明它的项目是 [0 个](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540stablelib%2Fx25519)。在锁文件能看到来路的项目里，把它带进来的主要是钱包连接 SDK：[10 个项目](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540stablelib%2Fx25519)经由 `@walletconnect/utils` 引入它。WalletConnect 用 X25519 协商会话密钥，加密钱包和应用之间经由中继转发的消息。这些项目接入钱包连接功能时，也就同时接收了一份它们大概从未单独评估过的密钥交换实现。这份实现如果出问题，受影响的是用户与钱包之间的加密通道，而项目自己的依赖声明里看不出它是被有意选用的。

Go 生态里的 `go-schnorrkel` 实现 sr25519 签名。[20 个项目](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2FChainSafe%2Fgo-schnorrkel)用到它，[18 个](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2FChainSafe%2Fgo-schnorrkel)单独依赖它，直接声明它的只有 [1 个](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2FChainSafe%2Fgo-schnorrkel)。这些项目大多是 L1 链，单独依赖多发生在节点客户端代码里。是哪个上游模块把它带进来的，我们的数据回答不了：Go 清单不记录父子关系。

作为对照，`ed25519consensus` 用户更多，有 [51 个项目](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fhdevalence%2Fed25519consensus)，单独依赖它的是 [11 个](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fhdevalence%2Fed25519consensus)，直接声明的有 [7 个](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fhdevalence%2Fed25519consensus)。

## 有多少是项目自己选的

回到全部 [291 对](site:builders?tab=single)单独依赖，看项目是怎么用上这个库的。能确认是项目在某个仓库里直接声明的，只有 [114 对](site:builders?tab=single)。另有 [10 对](site:builders?tab=single)以子模块或拷贝的方式内置，[77 对](site:builders?tab=single)是间接引入的，还有 [90 对](site:builders?tab=single)看不出引入深度。也就是说，能确认由项目自己选定的单点不到一半。

## 长期看该关注什么

注意力、审计和资助，往往跟着下载量和星标走。这些指标会把人引向 `@noble/hashes` 这样的库。它们当然重要，被大量使用，也通常有人在看。单点风险却在另一个地方：在项目经由一条自己没有设计过的依赖链继承下来的窄库里。对这些库来说，一个缺陷、一个无人接手的仓库，在项目内部都没有替代品。

所以更有用的做法是把两个视角放在一起看：一个库被多少项目单独依赖，以及这些项目里有多少是自己直接声明的。被单独依赖多、直接声明少的库，是最容易被所有人忽略的那一类。[研究者与工程师专区的单点页](site:builders?tab=single)就是按这个视角排的。

## 数据看不到的

- “单独依赖”是评分 S 维度的规则：这个库是项目在某个功能和位置上该原语的唯一提供者。它不说明这段代码在热路径上。
- Go 清单不记录父子关系，所以 `go-schnorrkel` 是谁带进来的，我们不知道，也不猜。我们的依赖表只收加密相关的包，没有生态归属字段。
- 锁文件不标记仅开发用的父包，部分间接引入可能只在测试或构建时出现。
- 我们没有维护者人数、资助记录或安全通告数据。本文不认为这里提到的任何库不安全或无人维护。
