# 主网核心合约核查记录

2026-12-18 · 基线 `c6c8dbf`。按同链地址去重，EVM 忽略大小写。92 个项目中新增 49 个项目各 1 个目标，跳过 43 个。全库从 65 个项目、97 个目标、366 条发现增至 114 个项目、146 个目标、514 条发现。原有发现全部保留。新增 Ethereum 46 个、BNB Chain 1 个、Arbitrum One 2 个。

逐项目执行 `cbom scan onchain --project <id>`。表中地址链接指向 YAML 的 source_url，发现数包括扫描器跟随的实现合约。跳过项仅说明本轮证据缺口或范围限制。

| 类别 | 核查 | 新增 | 跳过 | 新增发现 |
|---|---:|---:|---:|---:|
| DeFi | 10 | 5 | 5 | 23 |
| Bridge | 23 | 9 | 14 | 21 |
| L2 | 35 | 32 | 3 | 96 |
| ZK | 24 | 3 | 21 | 8 |

## DeFi

| 状态 | 项目或 target_id | chain | 主网地址与出处，或跳过原因 | 区块 | 发现 |
|---|---|---|---|---:|---:|
| 跳过 | babylon-protocol | — | BTC 质押与原生链为主，未核实 TBV 在支持链上的正式入口 | — | — |
| 跳过 | curvance | — | [官方 SDK](https://github.com/curvance/curvance-sdk/blob/master/src/contracts/monad-mainnet.json) 指向 Monad L1，超出本次 RPC 扩展范围 | — | — |
| 跳过 | dogecoin | — | 原生 UTXO 链 | — | — |
| 跳过 | internet-computer | — | 原生 canister，不属于 EVM 或 Solana | — | — |
| 新增 | `kelp/token` | evm:1 | [`0xa1290d69c65a6fe4df752f95823fae25cb99e5a7`](https://etherscan.io/address/0xA1290d69c65A6Fe4DF752f95823fae25cB99e5A7#code) | 26655624 | 3 |
| 新增 | `liquid-collective/token` | evm:1 | [`0x8c1bed5b9a0928467c9b1341da1d7bd5e10b6549`](https://etherscan.io/address/0x8c1bed5b9a0928467c9b1341da1d7bd5e10b6549#code) | 26655624 | 6 |
| 新增 | `maple/vault` | evm:1 | [`0x80ac24aa929eaf5013f6436cda2a7ba190f5cc0b`](https://etherscan.io/address/0x80ac24aa929eaf5013f6436cda2a7ba190f5cc0b#code) | 26655625 | 5 |
| 新增 | `ssv-network/network` | evm:1 | [`0xdd9bc35ae942ef0cfa76930954a156b3ff30a4e1`](https://docs.ssv.network/build/smart-contracts/) | 26655622 | 7 |
| 新增 | `symbiotic/vault-factory` | evm:1 | [`0xaeb6bdd95c502390db8f52c8909f703e9af6a346`](https://docs.symbiotic.fi/get-started/resources/addresses) | 26655622 | 2 |
| 跳过 | tbtc | — | 同一主代币已登记为 threshold/tbtc | — | — |

## Bridge

| 状态 | 项目或 target_id | chain | 主网地址与出处，或跳过原因 | 区块 | 发现 |
|---|---|---|---|---:|---:|
| 跳过 | anetabtc | — | Cardano / Ergo 部署，链不支持 | — | — |
| 跳过 | boringdao | — | 未找到可核实的在用桥入口，排除治理代币 | — | — |
| 新增 | `butter-network/router` | evm:1 | [`0xee030ec6f4307411607e55acd08e628ae6655b86`](https://etherscan.io/address/0xEE030ec6F4307411607E55aCD08e628Ae6655B86#code) | 26655626 | 1 |
| 跳过 | composable-finance | — | 未核实在用的 EVM / Solana IBC 网关 | — | — |
| 新增 | `debridge/dln-source` | evm:1 | [`0xef4fb24ad0916217251f553c0596f8edc630eb66`](https://etherscan.io/address/0xef4fb24ad0916217251f553c0596f8edc630eb66#code) | 26655627 | 6 |
| 跳过 | everrise | — | 未核实 EverBridge 入口，排除 RISE 代币 | — | — |
| 跳过 | gasp | — | 未核实主网 Rolldown 合约出处 | — | — |
| 跳过 | hashport | — | [退出运营计划](https://gov.saucerswap.finance/t/reallocation-of-reward-weights-from-hashport-bridged-v1-and-v2-pools/348)，未确认仍在用的入口 | — | — |
| 新增 | `hop-protocol/usdc-bridge` | evm:1 | [`0x3666f603cc164936c1b87e207f36beba4ac5f18a`](https://etherscan.io/address/0x3666f603cc164936c1b87e207f36beba4ac5f18a#code) | 26655626 | 3 |
| 新增 | `iotube/token-safe` | evm:1 | [`0xc2e0f31d739cb3153ba5760a203b3bd7c27f0d7a`](https://github.com/iotubeproject/ioTube/blob/master/scripts/addresses.js) | 26655632 | 1 |
| 跳过 | keep-network | — | 旧版 Keep，避免与 Threshold 的 tBTC 重复 | — | — |
| 跳过 | meson | — | 未核实主网交换入口，排除同名 Meson Network | — | — |
| 跳过 | multichain | — | 原桥停运，排除历史路由 | — | — |
| 跳过 | nomad | — | 原桥停止常规运营，排除历史恢复合约 | — | — |
| 新增 | `pepeteam-bridge/erc20-bridge` | evm:1 | [`0x0de7b091a21bd439bdb2dfbb63146d9cea21ea83`](https://github.com/crypto-pepe/bridge-evm-contracts/blob/develop/deployments/mainnet/ERC20Bridge_Proxy.json) | 26655633 | 1 |
| 跳过 | pumpbtc | — | [部署脚本注释](https://github.com/pumpbtc/pumpbtc-contract/blob/main/scripts/deploy/deploy-mainnet.js) 的 PumpStaking 地址无代码，排除包装代币 | — | — |
| 跳过 | relaychain | — | 未核实在用的 ChainBridge 部署 | — | — |
| 跳过 | rosen-bridge | — | 未确认 Ethereum 锁定地址为可执行合约 | — | — |
| 跳过 | supra | — | 未核实 Ethereum 跨链网关，排除预言机与原生链节点 | — | — |
| 新增 | `symbiosis/bridge` | evm:1 | [`0x5523985926aa12ba58dc5ad00ddca99678d7227e`](https://etherscan.io/address/0x5523985926Aa12BA58DC5Ad00DDca99678D7227E#code) | 26655626 | 4 |
| 新增 | `wanchain/cctp-bridge` | evm:1 | [`0xec0d8cfd081ccce2d6ed4e3dd8f248d3caa3d24b`](https://docs.wanchain.org/developers/wanbridge-api/3.-circle-cctp-cross-chain/3.1-evm-compatible-chains) | 26655630 | 1 |
| 新增 | `wbtc/token` | evm:1 | [`0x2260fac5e5542a773aa44fbcfedf7c193bc2c599`](https://etherscan.io/address/0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599#code) | 26655626 | 1 |
| 新增 | `xy-finance/vault` | evm:1 | [`0x57ea46759fed1b47c200a9859e576239a941df76`](https://etherscan.io/address/0x57eA46759fed1B47C200a9859e576239A941df76#code) | 26655627 | 3 |

## L2

| 状态 | 项目或 target_id | chain | 主网地址与出处，或跳过原因 | 区块 | 发现 |
|---|---|---|---|---:|---:|
| 新增 | `arbitrum/delayed-inbox` | evm:1 | [`0x4dbd4fc535ac27206064b68ffcf827b0a60bab3f`](https://etherscan.io/address/0x4dbd4fc535ac27206064b68ffcf827b0a60bab3f#code) | 26655639 | 4 |
| 新增 | `arbitrum-nova/sequencer-inbox` | evm:1 | [`0x211e1c4c7f1bf5351ac850ed10fd68cffcf6c21b`](https://etherscan.io/address/0x211e1c4c7f1bf5351ac850ed10fd68cffcf6c21b#code) | 26655639 | 4 |
| 新增 | `base/portal` | evm:1 | [`0x49048044d57e1c92a77f79988d21fa8faf74e97e`](https://etherscan.io/address/0x49048044D57e1C92A77f79988d21Fa8fAF74E97e#code) | 26655639 | 2 |
| 新增 | `bob/portal` | evm:1 | [`0x8adee124447435fe03e3cd24df3f4cae32e65a3e`](https://github.com/ethereum-optimism/superchain-registry/blob/main/superchain/extra/addresses/addresses.json) | 26655636 | 1 |
| 新增 | `boba-network/portal` | evm:1 | [`0x7b02d13904d8e6e0f0efaf756ab14cb0ff21ee7e`](https://github.com/ethereum-optimism/superchain-registry/blob/main/superchain/extra/addresses/addresses.json) | 26655636 | 2 |
| 新增 | `celo/portal` | evm:1 | [`0xc5c5d157928bdbd2acf6d0777626b6c75a9eaedc`](https://github.com/ethereum-optimism/superchain-registry/blob/main/superchain/extra/addresses/addresses.json) | 26655637 | 1 |
| 新增 | `cronos-zkevm/rollup` | evm:1 | [`0x7b2da4e77bae0e0d23c53c3be6650497d0576cfc`](https://etherscan.io/address/0x7b2DA4e77BAE0e0d23c53C3BE6650497d0576CFc#code) | 26655653 | 5 |
| 跳过 | deri-chain | — | 未核实主网父链 Inbox 地址 | — | — |
| 新增 | `fluent/rollup` | evm:1 | [`0x1cf53fd9cd0b713be29f2b41ca17a943f138727f`](https://etherscan.io/address/0x1cF53Fd9CD0b713be29F2b41cA17A943f138727f#code) | 26655639 | 3 |
| 新增 | `fraxtal/portal` | evm:1 | [`0x36cb65c1967a0fb0eee11569c51c2f2aa1ca6f6d`](https://github.com/ethereum-optimism/superchain-registry/blob/main/superchain/extra/addresses/addresses.json) | 26655637 | 2 |
| 新增 | `fuel-ignition/message-portal` | evm:1 | [`0xaeb0c00d0125a8a788956ade4f4f12ead9f65ddf`](https://etherscan.io/address/0xAEB0c00D0125A8a788956ade4f4F12Ead9f65DDf#code) | 26655640 | 4 |
| 新增 | `gnosis/omnibridge` | evm:1 | [`0x88ad09518695c6c3712ac10a214be5109a655671`](https://docs.gnosischain.com/bridges/brige-limits) | 26655644 | 1 |
| 新增 | `hemi/portal` | evm:1 | [`0x39a0005415256b9863afe2d55edcf75ecc3a4d7e`](https://etherscan.io/address/0x39a0005415256B9863aFE2d55Edcf75ECc3A4D7e#code) | 26655640 | 2 |
| 新增 | `ink/portal` | evm:1 | [`0x5d66c1782664115999c47c9fa5cd031f495d3e4f`](https://github.com/ethereum-optimism/superchain-registry/blob/main/superchain/extra/addresses/addresses.json) | 26655637 | 3 |
| 新增 | `katana/rollup` | evm:1 | [`0x100d3ca4f97776a40a7d93db4abf0fea34230666`](https://etherscan.io/address/0x100d3ca4f97776A40A7D93dB4AbF0FEA34230666#code) | 26655653 | 5 |
| 跳过 | lightning-network | — | 比特币支付通道网络 | — | — |
| 新增 | `linea/message-service` | evm:1 | [`0xd19d4b5d358258f05d7b411e21a1460d11b0876f`](https://etherscan.io/address/0xd19d4B5d358258f05D7B411E21A1460D11B0876F#code) | 26655641 | 10 |
| 新增 | `lisk/portal` | evm:1 | [`0x26db93f8b8b4f7016240af62f7730979d353f9a7`](https://etherscan.io/address/0x26dB93F8b8b4f7016240af62F7730979d353f9A7#code) | 26655641 | 2 |
| 跳过 | loopring-c75da9fc14 | — | [DEX 已关闭](https://www.theblock.co/news/defi/2026-06-29-loopring-sunsets-dex-406492)，不登记旧交易入口 | — | — |
| 新增 | `manta/standard-bridge` | evm:1 | [`0x3b95bc951ee0f553ba487327278cac44f29715e5`](https://etherscan.io/address/0x3B95bC951EE0f553ba487327278cAc44f29715E5#code) | 26655644 | 4 |
| 新增 | `mantle/standard-bridge` | evm:1 | [`0x95fc37a27a2f68e3a647cdc081f0a89bb47c3012`](https://etherscan.io/address/0x95fC37A27a2f68e3A647CDc081F0A89bb47c3012#code) | 26655641 | 4 |
| 新增 | `megaeth/portal` | evm:1 | [`0x7f82f57f0dd546519324392e408b01fcc7d709e8`](https://etherscan.io/address/0x7f82f57F0Dd546519324392e408b01fcC7D709e8#code) | 26655642 | 2 |
| 新增 | `metis/standard-bridge` | evm:1 | [`0x3980c9ed79d2c191a89e02fa3529c60ed6e9c04b`](https://etherscan.io/address/0x3980c9ed79d2c191A89E02Fa3529C60eD6e9c04b#code) | 26655642 | 4 |
| 新增 | `morph/rollup` | evm:1 | [`0x759894ced0e6af42c26668076ffa84d02e3cef60`](https://etherscan.io/address/0x759894Ced0e6af42c26668076Ffa84d02E3CeF60#code) | 26655643 | 3 |
| 新增 | `op-mainnet/portal` | evm:1 | [`0xbeb5fc579115071764c7423a4f12edde41f106ed`](https://github.com/ethereum-optimism/superchain-registry/blob/main/superchain/extra/addresses/addresses.json) | 26655635 | 3 |
| 新增 | `opbnb/portal` | evm:56 | [`0x1876ea7702c0ad0c6a2ae6036de7733edfbca519`](https://docs.bnbchain.org/bnb-opbnb/core-concepts/opbnb-protocol-addresses/) | 140022660 | 2 |
| 新增 | `plume-mainnet/inbox` | evm:1 | [`0x943fc691242291b74b105e8d19bd9e5dc2fcba1d`](https://docs.plume.org/plume/developers/contract-addresses) | 26655645 | 4 |
| 新增 | `polygon/root-chain-manager` | evm:1 | [`0xa0c68c638235ee32657e8f720a23cec1bfc77c77`](https://github.com/maticnetwork/static/blob/master/network/mainnet/v1/index.json) | 26655645 | 2 |
| 新增 | `starknet/core` | evm:1 | [`0xc662c410c0ecf747543f5ba90660f6abebd9c8c4`](https://etherscan.io/address/0xc662c410C0ECf747543f5bA90660f6ABeBD9C8c4#code) | 26655643 | 2 |
| 新增 | `superseed/portal` | evm:1 | [`0x2c2150aa5c75a24fb93d4fd2f2a895d618054f07`](https://etherscan.io/address/0x2c2150aa5c75A24fB93d4fD2F2a895D618054f07#code) | 26655648 | 3 |
| 新增 | `taiko/bridge` | evm:1 | [`0xd60247c6848b7ca29eddf63aa924e53db6ddd8ec`](https://etherscan.io/address/0xd60247c6848B7Ca29eDdF63AA924E53dB6Ddd8EC#code) | 26655643 | 2 |
| 新增 | `unichain/portal` | evm:1 | [`0x0bd48f6b86a26d3a217d0fa6ffe2b491b956a7a2`](https://github.com/ethereum-optimism/superchain-registry/blob/main/superchain/extra/addresses/addresses.json) | 26655638 | 3 |
| 新增 | `x-layer/portal` | evm:1 | [`0x64057ad1ddac804d0d26a7275b193d9daca19993`](https://web3.okx.com/id/onchainos/dev-docs/xlayer/developer/build-on-xlayer/contracts) | 26655645 | 2 |
| 新增 | `xai/inbox` | evm:42161 | [`0xae21fda3de92de2fdaf606233b2863782ba046f9`](https://github.com/OffchainLabs/arbitrum-chain-sdk/blob/main/src/utils/__snapshots__/registerNewNetwork.unit.test.ts.snap) | 534397639 | 4 |
| 新增 | `zora/portal` | evm:1 | [`0x1a0ad011913a150f69f6a19df447a0cfd9551054`](https://github.com/ethereum-optimism/superchain-registry/blob/main/superchain/extra/addresses/addresses.json) | 26655638 | 1 |

## ZK

| 状态 | 项目或 target_id | chain | 主网地址与出处，或跳过原因 | 区块 | 发现 |
|---|---|---|---|---:|---:|
| 跳过 | arkworks | — | 密码学库 | — | — |
| 跳过 | eigen-network | — | 收录对象为 zkVM，未确认统一主网验证器 | — | — |
| 跳过 | encoins | — | Cardano 部署，链不支持 | — | — |
| 新增 | `fluidkey/hydrator` | evm:42161 | [`0x1a93629bfcc6e9c7241e587094fae26f62503fad`](https://github.com/fluidkey/fluidkey-hydrator/blob/main/README.md) | 534397900 | 0 |
| 跳过 | hopr | — | 通道部署涉及 Gnosis Chain，超出本次 RPC 扩展范围，排除 ERC-20 | — | — |
| 跳过 | linea-prover | — | 与 linea 共用 L1 入口，未另证独立主网入口 | — | — |
| 跳过 | noir | — | DSL 和编译器 | — | — |
| 跳过 | pirate-chain | — | 原生隐私链 | — | — |
| 跳过 | powdr-labs | — | 证明工具链 | — | — |
| 跳过 | privacy-boost | — | 未核实主网池或验证器地址 | — | — |
| 新增 | `risc-zero/verifier-router` | evm:1 | [`0x8eab2d97dfce405a1692a21b3ff3a172d593d319`](https://dev.risczero.com/api/blockchain-integration/contracts/verifier) | 26655646 | 3 |
| 跳过 | shadecash | — | 未确认仍在用的受支持链主网池 | — | — |
| 跳过 | sherpa-cash | — | 未确认仍在用的受支持链主网池 | — | — |
| 跳过 | status | — | 收录的客户端与库未指向独立验证入口 | — | — |
| 跳过 | tacit | — | 已找到链上页面封装，未确认其为验证器或核心支付合约 | — | — |
| 跳过 | the-interfold | — | 未核实主网验证入口 | — | — |
| 新增 | `umbra/core` | evm:1 | [`0xfb2dc580eed955b528407b4d36ffafe3da685401`](https://github.com/ScopeLift/umbra-protocol) | 26655646 | 5 |
| 跳过 | valida | — | 虚拟机和证明工具链 | — | — |
| 跳过 | zcash-via-near-intents | — | NEAR / Zcash 路径，链不支持 | — | — |
| 跳过 | zk-email | — | [查到的 JWT 部署](https://docs.zk.email/jwt-tx-builder/contracts) 为 Base Sepolia，未核实对应主网入口 | — | — |
| 跳过 | zkapi | — | 未核实独立的主网验证器 | — | — |
| 跳过 | zkbob | — | [Polygon USDC 池已关闭](https://docs.zkbob.com/zkbob-overview/zkbob-pools/usdc-pool-on-polygon)，未确认替代入口 | — | — |
| 跳过 | zkmove | — | Move 证明工具链 | — | — |
| 跳过 | zokrates | — | DSL 和证明工具链 | — | — |

## 核查备注

- Arbitrum One 公共 RPC 为 `https://arbitrum-one-rpc.publicnode.com`，环境变量为 `CBOM_RPC_EVM_42161`。实测 eth_chainId 返回 0xa4b1。
- fluidkey/hydrator 在区块 534397900 有 901 字节运行时代码，规则命中为零。零命中不代表没有密码学用途。
- wanchain/cctp-bridge 首次读代码返回 header not found，重试成功。pumpbtc/staking 候选 `0xd7c019326b5c22a6a2e0aadd1241af94ff7ecf7b` 在 Ethereum 区块 26655633 无代码，未保留。
- Cronos zkEVM 和 Katana 的 L1 代理经只读调用交叉核对，getChainId() 返回 388，networkName() 返回 katana。Superseed 的代理归属另参见 [L2BEAT 的链上解析](https://github.com/l2beat/l2beat/blob/main/packages/config/src/projects/superseed/discovered.json)。
- MegaETH 已有 [主网上线后的官方公告](https://www.megaeth.com/blog-news/mega-is-live) 和可实扫的 Ethereum Portal。WBTC 采用托管铸销的主代币入口。Maple 采用 syrupUSDC 金库。

## 全库校验

- `make validate build-db export-graph` 通过。SQLite 与 DuckDB 均为 146 个目标、114 个覆盖项目和 514 条发现。图包含 1,303 个节点和 59,322 条边。
- `cbom export site` 导出 280 个项目分片，`cbom export cyclonedx` 导出 280 份通过 CycloneDX 1.6 校验的 BOM。
- `python -m pytest -q tests` 通过 645 项，有一条 tree-sitter 弃用警告。
- Web 构建通过，Vite 提示 Paths.tsx 同时被静态和动态导入。前端单元测试通过 104 项。
