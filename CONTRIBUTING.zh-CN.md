# 参与贡献 crypto-cbom

[English](CONTRIBUTING.md)

crypto-cbom 是一个开放数据集，记录区块链项目、交易所、托管机构和钱包所依赖的密码学。任何人都可以参与：不需要了解代码，大多数线索只要填一张表单。

## 贡献方式

| 你手里有 | 使用 |
| --- | --- |
| 应该收录的项目或 GitHub 仓库 | [新项目或新仓库](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-project.yml)表单 |
| 某个仓库用某个库实现了某种密码学算法 | [开源依赖线索](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-dependency.yml)表单 |
| 与已收录项目有关的公开安全公告、CVE 或审计结论 | [公开安全线索](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-security.yml)表单 |
| 错误的库映射、仓库用途、项目类型或声明 | [映射纠错](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-mapping.yml)表单 |
| 代码、SQL 视角或较大的数据改动 | Pull request（见 [Pull request](#pull-request)） |

`…/issues/new?template=intake-dependency.yml&project_id=ethereum` 这样的链接会打开表单并预填项目 ID。未公开的漏洞不要写进 Issue，见 [SECURITY.md](SECURITY.md)。

## 线索的审阅流程

1. 提交者填写表单。每张表单都要求勾选同意以 CC BY-SA 4.0 授权。
2. 机器人（`.github/workflows/intake.yml`）检查各字段，用 GitHub API 验证仓库，在临时数据目录里把线索转换成草稿改动，并用完整的目录校验编译它。机器人回复一条评论，之后一直更新这同一条评论。根据结果编辑 Issue 即可，每次编辑都会重新检查。未通过的线索会加上 `intake:invalid`。
3. 维护者核对证据后加上 `intake:accepted` 标签。
4. 机器人推送 `intake/issue-<n>` 分支，在这个分支上触发 "Validate CBOM" 工作流，并在 Issue 里评论一个 compare 链接，PR 标题和 `Closes #<n>` 已经预填。机器人自己不创建 PR。
5. 维护者点开链接创建 PR，按 PR 模板里的审阅清单检查 diff，必要时直接在分支上修改。
6. CI 通过后用 squash 合并，Issue 随之关闭。

给维护者的细节：

- **重新生成。** 机器人只在加标签时运行。Issue 被编辑后需要按新内容重新生成时，去掉再加上 `intake:accepted`。机器人会先用 `git merge -s ours` 把 `main` 记为分支的一个父提交，再把整个工作树恢复成 `main`，然后重新转换线索。所以分支上始终只有一份生成的改动，推送总是快进。
- **手动修改后不再自动重新生成。** 分支上只要有作者邮箱不是机器人（`41898282+github-actions[bot]@users.noreply.github.com`）的提交，机器人就不重新生成，只在 Issue 里说明。可以继续手动修改，或者删除分支后重新加标签。
- **删除和声明修改**不会自动转换。机器人把它们记到 `data/reviewed/intake_corrections.tsv`，加上 `needs-manual-edit`，由维护者在分支上手动修改。
- **PR 上的 CI。** 机器人用 `workflow_dispatch` 触发校验，因为用工作流令牌推送的提交不会触发 `push` 和 `pull_request` 工作流。如果 PR 页面上没有显示这些检查，关闭再重新打开 PR：`reopened` 事件由维护者触发，会正常运行 PR 检查。
- **合并后的重扫。** 扫描不在 Actions 里运行。合并后，维护者在本地对每个受影响的项目按下面的顺序运行，并把扫描结果作为单独的提交：

  ```sh
  python pipelines/scan_deps.py --project ID --pin-from-scope --pin-new   # 新仓库的第一次依赖扫描
  cbom fetch --project ID
  cbom scan code --project ID --tiers t0,t2
  cbom scan reach --project ID
  ```

  `--pin-new` 只用于新加仓库的第一次扫描。之后的每次依赖重扫（库目录或映射纠错之后）只用 `--pin-from-scope`，已有仓库的固定提交不会改变，依赖扫描和代码扫描始终在同一个提交上。如果某个仓库在固定提交里自带无效的清单文件（例如故意写坏的测试 fixture），扫描会以 `Incomplete scan` 停下；在 GitHub 上核对该提交下的文件后，加 `--accept-partial <repo_id>` 重跑，并在 PR 描述里写明文件和理由。

## 数据约定

- **ID。** 项目 ID 由小写字母、数字和连字符组成（`^[a-z0-9][a-z0-9-]{1,63}$`）。仓库 ID 是小写的 `<项目>/<owner>/<repo>`。声明、库和线索使用稳定的 ID。
- **证据。** 声明指向固定到 40 位提交号的 GitHub blob 行链接（`#L10` 或 `#L10-L12`），并在 `verbatim_quote` 中逐字引用链接所指的内容。库映射要给出评审能打开的来源。不要编造证据：没有可核对来源的声明不会被接受。
- **库**用不带版本的 PURL 标识（`pkg:cargo/sha2`、`pkg:npm/%40noble/curves`，C/C++ 和 Solidity 源码用 `pkg:github/bitcoin-core/secp256k1`）。映射到多个算法的库需要 `is_multi_algo: 1`。
- **仓库用途。** 每个仓库都有 `purpose`：`node_client`、`contracts`、`sdk`、`wallet`、`key_management`、`proof_system`、`crypto_library`、`service` 或 `other`。
  - 主要职责是生成、保存、分片或恢复私钥的仓库（MPC/TSS 库、恢复工具、密钥生成器）归为 `key_management`。
  - 替用户持有密钥并签名交易的 SDK 或应用（钱包 SDK、硬件钱包固件和 App）归为 `wallet`。
  - 只封装 REST/WebSocket API 的交易所 SDK 归为 `sdk`。
  - 储备金证明、ZK 证明器归为 `proof_system`。
  - 没有显式写 `purpose` 时，按历史字段 `role` 推导（node、execution_client、consensus_client → node_client；prover → proof_system；crypto_core → crypto_library；bridge 在 Solidity、Vyper、Move、Cairo 仓库中为 contracts，否则为 service）。
- **收录规则。**
  - 用 GitHub API 返回的规范名 `full_name` 登记（包括大小写）。改过名的仓库用新名字登记。
  - fork 仓库只有在写了一句收录理由（仓库的 `notes`）并有 `fork_of` 关系时才收录。fork 自未收录组织的仓库不收录。
  - 只有文档的仓库、代码已迁到别处的归档仓库、纯前端仓库和与密码学无关的工具不收录。
  - 已归档的仓库只由维护者登记（`pipelines/add_repos.py --allow-archived`，会标记 `is_active: 0`），表单不收录。
- **标签**来自固定词表：`hardware_wallet`、`proof_of_reserves`、`mpc`、`onchain_orderbook`、`exchange_api`、`account_abstraction`、`archived_upstream`。新增标签需要在 PR 里修改 schema。
- **机构关联**连接两个已收录的项目（`operated_by`、`built_by`、`spun_out_of`、`owned_by`），需要 https 来源，通常是说明这层关系的官方页面。
- **扫描器的已知局限。** CMake 解析器不区分条件块，所以写在 `if(BUILD_TESTING)` 里的 `find_package` 找到的密码学库也会记为 production。如果因此分类错误，请用映射纠错表单。

## 本地检查

在检出目录中安装包（`python -m pip install -e '.[test]'`）后：

```sh
cbom intake check --body-file lead.md --offline --dry-run   # 与机器人相同的检查，不调用 GitHub API
make validate build-db export-graph
python -m pytest -q tests
cbom bench --confirmed-only
cd web && npm ci && npm run test:unit && npm run build
```

`cbom intake check` 根据正文的段落标题推断表单类型（也可以用 `--kind` 指定），从不修改 `data/`，加 `--dry-run` 时打印草稿 diff，草稿通过编译时退出码为 0。每种表单的样例在 `tests/fixtures/intake/`。

## Pull request

- 改动保持聚焦，并附上评审复现所需的证据。
- 运行上面的检查。`make export-graph` 会重写 `dist/graph.json`，有变化时一并提交。
- 提交信息用英文祈使句，正文说明改了什么、为什么。
- 审阅清单见 PR 模板。

## 许可

`data/` 下的数据和生成的数据集按 [CC BY-SA 4.0](LICENSE-DATA) 授权，代码按 [Apache-2.0](LICENSE) 授权。提交表单或 PR 即表示你同意按这些条款授权你的贡献。另见 [NOTICE](NOTICE)。
