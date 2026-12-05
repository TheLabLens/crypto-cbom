# 官网宣称 vs. 代码实际依赖交叉验证报告

项目取自多源暂存目录，按优先分审核并限定为有已核实核心仓库的样本。每个登记仓库固定到一个提交，每种支持的清单格式选路径最浅的一份，同深度按路径排序。锁文件可能包含测试工具、可选功能或传递依赖。库到原语的映射表示依赖具备该能力，运行时调用仍需代码核对。

## 总体统计

| 项目 | 仓库 | 加密库 | 算法原语 | 依赖记录 | 官网宣称 | 有宣称项目 |
| --- | --- | --- | --- | --- | --- | --- |
| 100 | 101 | 404 | 93 | 4084 | 19 | 5 |

## 扫描范围

扫描支持 Cargo.lock、go.mod、npm、Yarn、pnpm 清单和 Git 子模块。空清单、目录树截断、其他语言及手写实现均可能造成漏检。

| 扫描项目 | 扫描仓库 | 读取清单 | 目录树被截断仓库 | 检出项目 |
| --- | --- | --- | --- | --- |
| 100 | 101 | 261 | 0 | 88 |

## 核心库识别覆盖率

分母取冻结清单中命中暂存候选、正式库或密码学名称规则的包，扣除经审核的编码、类型、协议集成等非核心项。其余未决候选全部计入分母。该指标衡量候选集内的识别能力，名称规则可能漏掉候选集外的包。

| 口径 | 已识别 | 候选 | 待映射 | 识别率 |
| --- | --- | --- | --- | --- |
| 不同 PURL | 369 | 430 | 61 | 85.81% |
| 项目 × PURL | 3114 | 3249 | 135 | 95.84% |

## 算法族占比

| 算法族 | 目录原语 | 目录占比 | 检出项目 |
| --- | --- | --- | --- |
| ECC | 25 | 26.88% | 88 |
| Hash-based | 25 | 26.88% | 88 |
| Symmetric | 25 | 26.88% | 87 |
| Other | 6 | 6.45% | 41 |
| Pairing | 6 | 6.45% | 63 |
| Finite-field | 2 | 2.15% | 14 |
| Lattice | 2 | 2.15% | 6 |
| RSA | 2 | 2.15% | 45 |

## 高频加密库

以含该库的不同项目数排序，跨仓库、版本及清单去重。

| 排名 | 加密库 | 检出项目 |
| --- | --- | --- |
| 1 | pkg:npm/%40noble/hashes | 41 |
| 2 | pkg:cargo/sha2 | 40 |
| 3 | pkg:golang/golang.org/x/crypto | 40 |
| 4 | pkg:cargo/hmac | 39 |
| 5 | pkg:cargo/rand_chacha | 37 |
| 6 | pkg:golang/github.com/decred/dcrd/dcrec/secp256k1/v4 | 37 |
| 7 | pkg:npm/elliptic | 37 |
| 8 | pkg:npm/hash.js | 37 |
| 9 | pkg:npm/hmac-drbg | 37 |
| 10 | pkg:cargo/keccak | 36 |
| 11 | pkg:cargo/sha3 | 36 |
| 12 | pkg:cargo/ecdsa | 35 |
| 13 | pkg:npm/%40scure/bip39 | 35 |
| 14 | pkg:npm/aes-js | 35 |
| 15 | pkg:npm/ethereum-cryptography | 35 |
| 16 | pkg:cargo/rfc6979 | 34 |
| 17 | pkg:npm/%40scure/bip32 | 34 |
| 18 | pkg:npm/js-sha3 | 33 |
| 19 | pkg:cargo/curve25519-dalek | 32 |
| 20 | pkg:npm/%40ethersproject/keccak256 | 32 |

## 高频算法原语

| 排名 | 原语 | 检出项目 |
| --- | --- | --- |
| 1 | keccak-256 | 87 |
| 2 | ecdsa-secp256k1 | 86 |
| 3 | sha-256 | 80 |
| 4 | blake2b | 75 |
| 5 | chacha20 | 75 |
| 6 | hmac | 73 |
| 7 | aes | 70 |
| 8 | x25519 | 69 |
| 9 | bip39 | 68 |
| 10 | sha3-256 | 67 |
| 11 | sha-512 | 66 |
| 12 | ed25519 | 65 |
| 13 | ecdsa | 61 |
| 14 | ripemd-160 | 60 |
| 15 | sha-1 | 60 |

## 差异总量

both 表示两条证据轨均存在。claimed_only 可能来自手写或内联实现、文档时差、计划中的用途或清单覆盖不足。detected_only 表示已收录的官网宣称没有提及该原语。尚无官网宣称的项目也计入总量。

| 对照状态 | 项目原语对 | 涉及项目 |
| --- | --- | --- |
| both | 17 | 5 |
| claimed_only | 2 | 2 |
| detected_only | 2300 | 88 |

## 官网宣称但代码未检出

| 项目 | 原语 | 用途 | 官网证据 |
| --- | --- | --- | --- |
| ethereum | bip32 | key_derivation | [官网原文](https://ercs.ethereum.org/ERCS/erc-2333) |
| sui | ml-dsa-65 | planned_signature | [官网原文](https://www.sui.io/blog/suis-post-quantum-signature-schemes.md) |

## 代码依赖存在但已收录官网宣称未提及

仅从已有官网宣称的项目取样。每种原语选一个项目，再按项目轮流展示，并链接到固定提交的清单。

| 项目 | 原语 | 依赖库 | 清单证据 |
| --- | --- | --- | --- |
| ethereum | des | pkg:cargo/des | [Cargo.lock](https://github.com/sigp/lighthouse/blob/57c2abc13078bf949e4d19df6178a644b064c32c/Cargo.lock) |
| solana | ecdsa-secp256k1 | pkg:cargo/k256 | [Cargo.lock](https://github.com/anza-xyz/agave/blob/1e809a7adad6b413f70c3e2171ab7a89b4fa9e87/Cargo.lock) |
| starknet | secp256k1-group | pkg:cargo/ark-secp256k1 | [Cargo.lock](https://github.com/software-mansion/pathfinder/blob/1700eb5cc5a20f403cdcbbc34c808707ae559aef/Cargo.lock) |
| sui | chacha20-poly1305 | pkg:cargo/ring | [Cargo.lock](https://github.com/mystenlabs/sui/blob/4d0ef5f6ab671a8a37e7756167e4521cdc79e7c2/Cargo.lock) |
| zksync-era | bcrypt-pbkdf | pkg:npm/bcrypt-pbkdf | [yarn.lock](https://github.com/matter-labs/zksync-era/blob/438a5e2fda4e53b2c7fb3809e6a88b4b6aef86c8/yarn.lock) |
| ethereum | blake3 | pkg:golang/github.com/zeebo/blake3 | [go.mod](https://github.com/ethereum/go-ethereum/blob/91bc0a9482cbab7c2f05696eb73dd4b9a0fea5b1/go.mod) |
| solana | shake128 | pkg:cargo/shake | [Cargo.lock](https://github.com/anza-xyz/agave/blob/1e809a7adad6b413f70c3e2171ab7a89b4fa9e87/Cargo.lock) |
| starknet | sha-1 | pkg:cargo/sha1 | [Cargo.lock](https://github.com/software-mansion/pathfinder/blob/1700eb5cc5a20f403cdcbbc34c808707ae559aef/Cargo.lock) |
| sui | hkdf | pkg:cargo/hkdf | [Cargo.lock](https://github.com/mystenlabs/sui/blob/4d0ef5f6ab671a8a37e7756167e4521cdc79e7c2/Cargo.lock) |
| zksync-era | x25519 | pkg:npm/tweetnacl | [yarn.lock](https://github.com/matter-labs/zksync-era/blob/438a5e2fda4e53b2c7fb3809e6a88b4b6aef86c8/yarn.lock) |
| ethereum | keccak-256 | pkg:golang/golang.org/x/crypto | [go.mod](https://github.com/ethereum/go-ethereum/blob/91bc0a9482cbab7c2f05696eb73dd4b9a0fea5b1/go.mod) |
| solana | aes-gcm-siv | pkg:cargo/aes-gcm-siv | [Cargo.lock](https://github.com/anza-xyz/agave/blob/1e809a7adad6b413f70c3e2171ab7a89b4fa9e87/Cargo.lock) |
| starknet | blake2b | pkg:cargo/blake2 | [Cargo.lock](https://github.com/software-mansion/pathfinder/blob/1700eb5cc5a20f403cdcbbc34c808707ae559aef/Cargo.lock) |
| sui | argon2 | pkg:cargo/argon2 | [Cargo.lock](https://github.com/mystenlabs/sui/blob/4d0ef5f6ab671a8a37e7756167e4521cdc79e7c2/Cargo.lock) |
| zksync-era | ecdsa-p256 | pkg:npm/%40noble/curves | [yarn.lock](https://github.com/matter-labs/zksync-era/blob/438a5e2fda4e53b2c7fb3809e6a88b4b6aef86c8/yarn.lock) |
| ethereum | hmac | pkg:golang/github.com/golang-jwt/jwt/v4 | [go.mod](https://github.com/ethereum/go-ethereum/blob/91bc0a9482cbab7c2f05696eb73dd4b9a0fea5b1/go.mod) |
| solana | sha-384 | pkg:cargo/sha2 | [Cargo.lock](https://github.com/anza-xyz/agave/blob/1e809a7adad6b413f70c3e2171ab7a89b4fa9e87/Cargo.lock) |
| starknet | ctr | pkg:cargo/ctr | [Cargo.lock](https://github.com/software-mansion/pathfinder/blob/1700eb5cc5a20f403cdcbbc34c808707ae559aef/Cargo.lock) |
| sui | md5 | pkg:cargo/md-5 | [Cargo.lock](https://github.com/mystenlabs/sui/blob/4d0ef5f6ab671a8a37e7756167e4521cdc79e7c2/Cargo.lock) |
| zksync-era | bip39 | pkg:npm/%40scure/bip39 | [yarn.lock](https://github.com/matter-labs/zksync-era/blob/438a5e2fda4e53b2c7fb3809e6a88b4b6aef86c8/yarn.lock) |
| ethereum | ripemd-160 | pkg:cargo/bitcoin_hashes | [Cargo.lock](https://github.com/sigp/lighthouse/blob/57c2abc13078bf949e4d19df6178a644b064c32c/Cargo.lock) |
| solana | siphash | pkg:cargo/siphasher | [Cargo.lock](https://github.com/anza-xyz/agave/blob/1e809a7adad6b413f70c3e2171ab7a89b4fa9e87/Cargo.lock) |
| starknet | blake2s | pkg:cargo/blake2 | [Cargo.lock](https://github.com/software-mansion/pathfinder/blob/1700eb5cc5a20f403cdcbbc34c808707ae559aef/Cargo.lock) |
| sui | poseidon | pkg:cargo/ark-crypto-primitives | [Cargo.lock](https://github.com/mystenlabs/sui/blob/4d0ef5f6ab671a8a37e7756167e4521cdc79e7c2/Cargo.lock) |
| zksync-era | pbkdf2 | pkg:npm/%40ethersproject/pbkdf2 | [yarn.lock](https://github.com/matter-labs/zksync-era/blob/438a5e2fda4e53b2c7fb3809e6a88b4b6aef86c8/yarn.lock) |

## 抗量子暴露面

每个状态内按项目去重，同一项目可能出现在多行。quantum_safe 统计含相应原语的项目，传统原语仍可能共存；官网宣称含明确标为计划中的方案。

| 量子状态 | 任一证据项目 | 官网宣称项目 | 代码依赖项目 |
| --- | --- | --- | --- |
| quantum_safe | 7 | 1 | 6 |
| unknown | 41 | 1 | 41 |
| vulnerable_grover | 88 | 4 | 88 |
| vulnerable_shor | 88 | 3 | 88 |
