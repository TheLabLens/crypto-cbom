## What and why / 改了什么、为什么

<!-- One paragraph. For intake drafts keep "Closes #N". / 一段话说明。intake 草稿保留 "Closes #N"。 -->

## Review checklist / 审阅清单

- [ ] Every new claim, mapping or lead has a source a reviewer can open: GitHub links are pinned to a commit and `verbatim_quote` matches the linked lines. / 每条新声明、映射或线索都有可打开的来源：GitHub 链接固定到提交，`verbatim_quote` 与链接所指的行一致。
- [ ] New repositories use GitHub's canonical `full_name`; forks have `notes` and a `fork_of` row; `purpose` follows the rules in CONTRIBUTING. / 新仓库用 GitHub 返回的规范名 `full_name` 登记；fork 有 `notes` 和 `fork_of` 关系；`purpose` 符合 CONTRIBUTING 的判定规则。
- [ ] Security leads contain only information that is already public. / 安全线索只包含已经公开的信息。
- [ ] `make validate build-db export-graph`, `python -m pytest -q tests` and `cbom bench --confirmed-only` pass; `dist/graph.json` is included if it changed. / 上述检查通过；`dist/graph.json` 有变化时一并提交。
- [ ] Intake drafts: the diff contains only the generated change; rows listed in `data/reviewed/intake_corrections.tsv` were edited by hand (`needs-manual-edit`). / intake 草稿：diff 只有生成的改动；`intake_corrections.tsv` 里的纠错已手动修改。
- [ ] After merge, a maintainer reruns the scans listed in CONTRIBUTING (new repositories: `--pin-from-scope --pin-new`; library or mapping fixes: `--pin-from-scope`) and commits the results separately. / 合并后，维护者按 CONTRIBUTING 重扫并单独提交扫描结果。
- [ ] Data is contributed under CC BY-SA 4.0 and code under Apache-2.0. / 数据按 CC BY-SA 4.0、代码按 Apache-2.0 授权。
