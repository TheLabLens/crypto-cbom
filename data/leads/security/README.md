# Public security leads / 公开安全线索

Each file `<project_id>-<issue>.yaml` holds the public security records of one project, one list entry
per affected library, algorithm or repository. `cbom intake apply` writes them from the "Public security
lead" Issue form; they can also be written by hand. `pipelines/validate.py` checks them against
`schema/security_lead.schema.json`, and `make build-db` loads them into the `security_leads` table. The
explorer lists them on the project page with their sources. They do not change any score.

每个文件 `<项目 ID>-<Issue 编号>.yaml` 记录一个项目的公开安全信息，每个受影响的库、算法或仓库一条。
`cbom intake apply` 根据"公开安全线索"表单生成，也可以手写。`pipelines/validate.py` 按
`schema/security_lead.schema.json` 校验，`make build-db` 载入 `security_leads` 表，项目页列出每条记录及来源。它们不参与评分。

```yaml
- lead_id: fuel-ignition-123-1
  project_id: fuel-ignition
  affected_kind: library        # library | algorithm | repository
  affected_id: pkg:npm/elliptic # PURL, algo_id, or the repo_id registered under the project
  summary: GHSA-848j-6mx2-7j84 (CVE-2025-14505) ...
  published: '2026-01-08'       # quoted, so YAML keeps it a string
  reference_urls:
  - https://github.com/advisories/GHSA-848j-6mx2-7j84
  intake_issue: 123             # omit for hand-written records
```

Only information that is already public belongs here. Undisclosed vulnerabilities go to the affected
project's own disclosure channel; see [SECURITY.md](../../../SECURITY.md).
只收录已经公开的信息。未公开的漏洞请走受影响项目自己的披露渠道，见 [SECURITY.md](../../../SECURITY.md)。
