# Contributing to crypto-cbom

[简体中文](CONTRIBUTING.zh-CN.md)

crypto-cbom is an open dataset of the cryptography that blockchain projects, exchanges, custodians and
wallets depend on. Anyone can contribute: you do not need to know the code base, and most leads only
need a form.

## Ways to contribute

| You have | Use |
| --- | --- |
| A project or GitHub repository that should be catalogued | [New project or repository](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-project.yml) form |
| A repository that uses a library for a cryptographic algorithm | [Open-source dependency lead](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-dependency.yml) form |
| A public advisory, CVE or audit finding about a catalogued project | [Public security lead](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-security.yml) form |
| A wrong library mapping, repository purpose, project category or claim | [Mapping correction](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-mapping.yml) form |
| Code, a SQL lens, or a larger data change | A pull request (see [Pull requests](#pull-requests)) |

A link such as `…/issues/new?template=intake-dependency.yml&project_id=ethereum` opens a form with the
project ID filled in. Undisclosed vulnerabilities never go into an Issue: see [SECURITY.md](SECURITY.md).

## How a lead is reviewed

1. You fill in a form. Every form asks you to license your submission under CC BY-SA 4.0.
2. A bot (`.github/workflows/intake.yml`) checks the fields, verifies repositories with the GitHub API,
   converts the lead into a draft change in a temporary copy of the data and compiles it with the full
   catalogue validation. It replies with one comment and keeps updating that same comment. Edit the
   Issue to fix any reported field; every edit is checked again. Failing leads get `intake:invalid`.
3. A maintainer checks the evidence and adds the `intake:accepted` label.
4. The bot pushes the branch `intake/issue-<n>`, starts the "Validate CBOM" workflow on it and comments
   a compare link with the pull request title and `Closes #<n>` filled in. The bot never opens pull
   requests itself.
5. The maintainer opens the pull request from that link, reviews the diff with the checklist in the
   pull request template and, if needed, edits the branch directly.
6. When CI passes the pull request is squash-merged, which closes the Issue.

Details for maintainers:

- **Regenerating.** The bot only runs when the label is added. To rebuild the draft after the Issue was
  edited, remove `intake:accepted` and add it again. The bot then records `main` as a parent of the
  branch (`git merge -s ours`), resets the whole tree to `main` and applies the lead again, so the
  branch always holds exactly one generated change and the push is a fast-forward.
- **Manual edits stop regeneration.** If the branch has a commit whose author email is not the bot's
  (`41898282+github-actions[bot]@users.noreply.github.com`), the bot does not regenerate and says so
  in the Issue. Keep editing by hand, or delete the branch and add the label again.
- **Removals and claim changes** are not converted automatically. The bot records them in
  `data/reviewed/intake_corrections.tsv` and adds `needs-manual-edit`; the maintainer makes the edit on
  the branch.
- **CI on the pull request.** The bot starts the validation with `workflow_dispatch`, because pushes
  made with the workflow token do not trigger `push` or `pull_request` workflows. If those checks do
  not show on the pull request, close and reopen it: the `reopened` event comes from the maintainer and
  runs the normal pull request checks.
- **Rescans after merge.** Scans do not run in Actions. After merging, a maintainer runs them locally in
  this order for each affected project and commits the scan results as a separate commit:

  ```sh
  python pipelines/scan_deps.py --project ID --pin-from-scope --pin-new   # first dependency scan of new repositories
  cbom fetch --project ID
  cbom scan code --project ID --tiers t0,t2
  cbom scan reach --project ID
  ```

  `--pin-new` is only for the first scan of newly added repositories. Every later dependency rescan
  (after a library or mapping fix) uses `--pin-from-scope` alone, so the pinned commits of existing
  repositories never move and dependency and code scans stay on the same commit. If a repository's own
  manifest is invalid at its pinned commit (for example a deliberately broken test fixture), the scan
  stops with `Incomplete scan`; check the file on GitHub at that commit, rerun with
  `--accept-partial <repo_id>`, and name the file and the reason in the pull request description.

## Data conventions

- **IDs.** Project IDs are lower-case letters, digits and hyphens (`^[a-z0-9][a-z0-9-]{1,63}$`).
  Repository IDs are `<project>/<owner>/<repo>` in lower case. Claims, libraries and leads keep stable IDs.
- **Evidence.** Claims point at a GitHub blob permalink pinned to a 40-character commit (`#L10` or
  `#L10-L12`) and quote the linked text verbatim in `verbatim_quote`. Library mappings name a source a
  reviewer can open. Do not invent evidence: a claim without a verifiable source is not accepted.
- **Libraries** are identified by versionless PURLs (`pkg:cargo/sha2`, `pkg:npm/%40noble/curves`,
  `pkg:github/bitcoin-core/secp256k1` for C/C++ and Solidity sources). A library mapped to more than one
  algorithm needs `is_multi_algo: 1`.
- **Repository purpose.** Each repository has a `purpose`: `node_client`, `contracts`, `sdk`, `wallet`,
  `key_management`, `proof_system`, `crypto_library`, `service` or `other`.
  - A repository whose main job is to generate, store, shard or recover private keys (MPC/TSS
    libraries, recovery tools, key generators) is `key_management`.
  - An SDK or app that holds keys for the user and signs transactions (wallet SDKs, hardware wallet
    firmware and apps) is `wallet`.
  - An exchange SDK that only wraps a REST/WebSocket API is `sdk`.
  - Proof-of-reserves and ZK provers are `proof_system`.
  - Without an explicit `purpose`, it is derived from the historical `role` (node, execution_client and
    consensus_client → node_client; prover → proof_system; crypto_core → crypto_library; bridge →
    contracts for Solidity, Vyper, Move and Cairo, otherwise service).
- **Which repositories are included.**
  - Register a repository under the canonical `full_name` returned by the GitHub API, including its
    case. A repository that was renamed is registered under its new name.
  - A fork is only included with a one-sentence reason (the repository's `notes`) and a `fork_of`
    relation. Forks of organisations that are not catalogued themselves are not included.
  - Documentation-only repositories, archived repositories whose code moved elsewhere, front-end-only
    repositories and tools unrelated to cryptography are not included.
  - Archived repositories are registered by maintainers only (`pipelines/add_repos.py --allow-archived`,
    which marks them `is_active: 0`); the intake form refuses them.
- **Tags** come from a fixed list: `hardware_wallet`, `proof_of_reserves`, `mpc`, `onchain_orderbook`,
  `exchange_api`, `account_abstraction`, `archived_upstream`. A new tag needs a schema change in a pull request.
- **Affiliations** link two catalogued projects (`operated_by`, `built_by`, `spun_out_of`, `owned_by`)
  and need an https source, usually the official page that states the relation.
- **Known scanner limits.** The CMake parser does not evaluate conditions, so a crypto library found by
  `find_package` inside `if(BUILD_TESTING)` is counted as production. Use the mapping correction form if
  that misclassifies a project.

## Checking locally

From a checkout, with the package installed (`python -m pip install -e '.[test]'`):

```sh
cbom intake check --body-file lead.md --offline --dry-run   # the same check the bot runs, without GitHub API calls
make validate build-db export-graph
python -m pytest -q tests
cbom bench --confirmed-only
cd web && npm ci && npm run test:unit && npm run build
```

`cbom intake check` infers the form from the section headings of the body (or takes `--kind`), never
changes `data/`, prints the draft diff with `--dry-run`, and exits 0 when the draft compiles. Samples
for every form are in `tests/fixtures/intake/`.

## Pull requests

- Keep the change focused and include the evidence a reviewer needs to reproduce it.
- Run the checks above. `make export-graph` rewrites `dist/graph.json`; commit it when it changes.
- Write commit messages in English, in the imperative mood, with a body that says what changed and why.
- The pull request template lists the review checklist.

## Licences

Data under `data/` and the generated datasets are licensed under
[CC BY-SA 4.0](LICENSE-DATA); code is licensed under [Apache-2.0](LICENSE). By submitting a form or a
pull request you agree to license your contribution under these terms. See [NOTICE](NOTICE).
