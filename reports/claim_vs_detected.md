# 官网宣称 vs. 代码实际依赖交叉验证报告

项目取自多源暂存目录，按优先分审核并限定为有已核实核心仓库的样本。按可解析的提交固定仓库快照，遍历目录树中的全部支持清单，包括示例和测试目录。锁文件可能包含测试工具、可选功能或传递依赖。库到原语的映射表示依赖具备该能力，运行时调用仍需代码核对。

## 总体统计

| 项目 | 仓库 | 加密库 | 算法原语 | 依赖记录 | 官网宣称 | 有宣称项目 |
| --- | --- | --- | --- | --- | --- | --- |
| 234 | 587 | 777 | 133 | 50141 | 19 | 5 |

## 扫描范围

扫描支持 Cargo、Go、npm、Yarn、pnpm、Git 子模块及 Foundry 清单。空清单、目录树截断、其他语言及手写实现均可能造成漏检。

| 扫描项目 | 登记快照 | 完整解析仓库 | 读取清单 | 目录树被截断仓库 | 检出项目 |
| --- | --- | --- | --- | --- | --- |
| 234 | 587 | 532 | 12303 | 0 | 215 |

## 核心库识别覆盖率

分母取冻结清单中命中暂存候选、正式库或密码学名称规则的包，扣除经审核的编码、类型、协议集成等非核心项。其余未决候选全部计入分母。该指标衡量候选集内的识别能力，名称规则可能漏掉候选集外的包。

| 口径 | 已识别 | 候选 | 待映射 | 识别率 |
| --- | --- | --- | --- | --- |
| 不同 PURL | 711 | 860 | 149 | 82.67% |
| 项目 × PURL | 14737 | 14889 | 152 | 98.98% |

## 算法族占比

| 算法族 | 目录原语 | 目录占比 | 检出项目 |
| --- | --- | --- | --- |
| ECC | 35 | 26.32% | 214 |
| Hash-based | 33 | 24.81% | 215 |
| Symmetric | 29 | 21.80% | 212 |
| Other | 13 | 9.77% | 157 |
| Lattice | 10 | 7.52% | 32 |
| Pairing | 8 | 6.02% | 162 |
| Finite-field | 3 | 2.26% | 91 |
| RSA | 2 | 1.50% | 175 |

## 高频加密库

以含该库的不同项目数排序，跨仓库、版本及清单去重。

| 排名 | 加密库 | 检出项目 |
| --- | --- | --- |
| 1 | pkg:npm/%40noble/hashes | 153 |
| 2 | pkg:npm/hash.js | 143 |
| 3 | pkg:npm/hmac-drbg | 143 |
| 4 | pkg:npm/elliptic | 142 |
| 5 | pkg:npm/js-sha3 | 134 |
| 6 | pkg:npm/%40noble/curves | 133 |
| 7 | pkg:npm/aes-js | 130 |
| 8 | pkg:npm/sha.js | 128 |
| 9 | pkg:npm/%40ethersproject/keccak256 | 125 |
| 10 | pkg:npm/%40ethersproject/hash | 124 |
| 11 | pkg:npm/%40ethersproject/signing-key | 124 |
| 12 | pkg:npm/%40scure/bip39 | 123 |
| 13 | pkg:npm/ethereum-cryptography | 122 |
| 14 | pkg:npm/%40scure/bip32 | 121 |
| 15 | pkg:npm/ripemd160 | 120 |
| 16 | pkg:npm/create-hash | 119 |
| 17 | pkg:npm/md5.js | 119 |
| 18 | pkg:npm/create-hmac | 118 |
| 19 | pkg:npm/keccak | 118 |
| 20 | pkg:npm/scrypt-js | 116 |

## 高频算法原语

| 排名 | 原语 | 检出项目 |
| --- | --- | --- |
| 1 | keccak-256 | 214 |
| 2 | ecdsa-secp256k1 | 211 |
| 3 | sha-256 | 210 |
| 4 | hmac | 206 |
| 5 | blake2b | 193 |
| 6 | sha-512 | 193 |
| 7 | sha3-256 | 193 |
| 8 | bip39 | 189 |
| 9 | aes | 186 |
| 10 | ecdsa-p256 | 186 |
| 11 | chacha20 | 185 |
| 12 | sha-1 | 185 |
| 13 | x25519 | 185 |
| 14 | ripemd-160 | 183 |
| 15 | ecdsa | 181 |

## 差异总量

both 表示两条证据轨均存在。claimed_only 可能来自手写或内联实现、文档时差、计划中的用途或清单覆盖不足。detected_only 表示已收录的官网宣称没有提及该原语。尚无官网宣称的项目也计入总量。

| 对照状态 | 项目原语对 | 涉及项目 |
| --- | --- | --- |
| both | 19 | 5 |
| detected_only | 8444 | 215 |

## 官网宣称但代码未检出

| 项目 | 原语 | 用途 | 官网证据 |
| --- | --- | --- | --- |

## 代码依赖存在但已收录官网宣称未提及

仅从已有官网宣称的项目取样。每种原语选一个项目，再按项目轮流展示，并链接到固定提交的清单。

| 项目 | 原语 | 依赖库 | 清单证据 |
| --- | --- | --- | --- |
| ethereum | des | pkg:cargo/des | [Cargo.lock](https://github.com/sigp/lighthouse/blob/57c2abc13078bf949e4d19df6178a644b064c32c/Cargo.lock) |
| solana | ecdsa-secp256k1 | pkg:cargo/k256 | [Cargo.lock](https://github.com/anza-xyz/agave/blob/1e809a7adad6b413f70c3e2171ab7a89b4fa9e87/Cargo.lock) |
| starknet | secp256k1-group | pkg:cargo/ark-secp256k1 | [Cargo.lock](https://github.com/software-mansion/pathfinder/blob/1700eb5cc5a20f403cdcbbc34c808707ae559aef/Cargo.lock) |
| sui | chacha20-poly1305 | pkg:cargo/ring | [Cargo.lock](https://github.com/MystenLabs/fastcrypto/blob/aa77b63c6f0e10121f8546de742e4a277fdd58ba/Cargo.lock) |
| zksync-era | bip39 | pkg:cargo/bip39 | [core/Cargo.lock](https://github.com/matter-labs/zksync-era/blob/438a5e2fda4e53b2c7fb3809e6a88b4b6aef86c8/core/Cargo.lock) |
| ethereum | blake3 | pkg:golang/github.com/zeebo/blake3 | [go.mod](https://github.com/ethereum/go-ethereum/blob/91bc0a9482cbab7c2f05696eb73dd4b9a0fea5b1/go.mod) |
| solana | x25519 | pkg:golang/golang.org/x/crypto | [experimental/private-tx/circuits/go.mod](https://github.com/anza-xyz/cryptography/blob/6b4630be7045243c1ada48e2982e510579ae9359/experimental/private-tx/circuits/go.mod) |
| starknet | sha-1 | pkg:cargo/sha1 | [Cargo.lock](https://github.com/software-mansion/pathfinder/blob/1700eb5cc5a20f403cdcbbc34c808707ae559aef/Cargo.lock) |
| sui | bcrypt-pbkdf | pkg:npm/bcrypt-pbkdf | [pnpm-lock.yaml](https://github.com/MystenLabs/ts-sdks/blob/fbb15265e094585b7f00a4805845764e7fd1c4c4/pnpm-lock.yaml) |
| zksync-era | pbkdf2 | pkg:npm/%40ethersproject/hdnode | [yarn.lock](https://github.com/matter-labs/era-contracts/blob/dff4535dec9f92c5f8a98208641f65823aee1ef1/yarn.lock) |
| ethereum | merkle-tree | pkg:golang/github.com/ferranbt/fastssz | [go.mod](https://github.com/ethereum/go-ethereum/blob/91bc0a9482cbab7c2f05696eb73dd4b9a0fea5b1/go.mod) |
| solana | stark | pkg:cargo/p3-uni-stark | [Cargo.lock](https://github.com/anza-xyz/cryptography/blob/6b4630be7045243c1ada48e2982e510579ae9359/Cargo.lock) |
| starknet | ecdsa-p256 | pkg:npm/%40peculiar/x509 | [docs/yarn.lock](https://github.com/software-mansion/pathfinder/blob/1700eb5cc5a20f403cdcbbc34c808707ae559aef/docs/yarn.lock) |
| sui | hkdf | pkg:cargo/hkdf | [Cargo.lock](https://github.com/MystenLabs/fastcrypto/blob/aa77b63c6f0e10121f8546de742e4a277fdd58ba/Cargo.lock) |
| zksync-era | rsa-encryption | pkg:npm/public-encrypt | [yarn.lock](https://github.com/matter-labs/zksync-wallet-vue/blob/d6b7fa2a2bd81a9a77a291d8a9ff9153d87eaa04/yarn.lock) |
| ethereum | keccak-256 | pkg:golang/golang.org/x/crypto | [go.mod](https://github.com/ethereum/go-ethereum/blob/91bc0a9482cbab7c2f05696eb73dd4b9a0fea5b1/go.mod) |
| solana | bulletproofs | pkg:cargo/solana-zk-sdk | [Cargo.lock](https://github.com/anza-xyz/agave/blob/1e809a7adad6b413f70c3e2171ab7a89b4fa9e87/Cargo.lock) |
| starknet | blake2b | pkg:cargo/blake2 | [Cargo.lock](https://github.com/software-mansion/pathfinder/blob/1700eb5cc5a20f403cdcbbc34c808707ae559aef/Cargo.lock) |
| sui | argon2 | pkg:cargo/argon2 | [Cargo.lock](https://github.com/mystenlabs/sui/blob/4d0ef5f6ab671a8a37e7756167e4521cdc79e7c2/Cargo.lock) |
| zksync-era | redjubjub | pkg:cargo/franklin-crypto | [tools/verifier-gen/Cargo.lock](https://github.com/matter-labs/era-contracts/blob/dff4535dec9f92c5f8a98208641f65823aee1ef1/tools/verifier-gen/Cargo.lock) |
| ethereum | hmac | pkg:golang/github.com/golang-jwt/jwt/v4 | [go.mod](https://github.com/ethereum/go-ethereum/blob/91bc0a9482cbab7c2f05696eb73dd4b9a0fea5b1/go.mod) |
| solana | ipa | pkg:cargo/solana-zk-sdk | [Cargo.lock](https://github.com/anza-xyz/agave/blob/1e809a7adad6b413f70c3e2171ab7a89b4fa9e87/Cargo.lock) |
| starknet | ctr | pkg:cargo/ctr | [Cargo.lock](https://github.com/software-mansion/pathfinder/blob/1700eb5cc5a20f403cdcbbc34c808707ae559aef/Cargo.lock) |
| sui | md5 | pkg:cargo/md-5 | [Cargo.lock](https://github.com/mystenlabs/sui/blob/4d0ef5f6ab671a8a37e7756167e4521cdc79e7c2/Cargo.lock) |
| zksync-era | poseidon2 | pkg:cargo/rescue_poseidon | [tools/verifier-gen/Cargo.lock](https://github.com/matter-labs/era-contracts/blob/dff4535dec9f92c5f8a98208641f65823aee1ef1/tools/verifier-gen/Cargo.lock) |

## 抗量子暴露面

每个状态内按项目去重，同一项目可能出现在多行。quantum_safe 统计含相应原语的项目，传统原语仍可能共存；官网宣称含明确标为计划中的方案。

| 量子状态 | 任一证据项目 | 官网宣称项目 | 代码依赖项目 |
| --- | --- | --- | --- |
| quantum_safe | 32 | 1 | 32 |
| unknown | 180 | 1 | 180 |
| vulnerable_grover | 215 | 4 | 215 |
| vulnerable_shor | 214 | 3 | 214 |
