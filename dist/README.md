[graph.json](graph.json) 包含项目、仓库、加密库和算法四层节点与对应证据边。运行 `make export-graph` 可从正式数据重建此文件，并刷新前端使用的三列图谱和 SQL 透镜快照。

`make build-db` 在本目录生成可本地查询的 `crypto_cbom.duckdb` 和 `crypto_cbom.sqlite`。

## 数据库下载与查询范围

| 发布附件 | 可查询内容 |
| --- | --- |
| `crypto_cbom.duckdb`、`crypto_cbom.sqlite` | 同一份正式 CBOM，含项目底账、仓库扫描、包间依赖边、库到原语映射及官方声明 |
| `universe.duckdb` | 六源采集时的项目池及当时的正式库匹配结果，表名为 `universe_projects` |

查询当前正式项目请使用 CBOM 数据库中的 `projects` 表。项目池快照保留了 12 月 6 日扩充正式项目前的匹配状态。[2026-12-07 数据库下载](https://github.com/TheLabLens/crypto-cbom/releases/tag/cbom-mappings-2026-12-07) · [扫描与映射报告](../reports/claim_vs_detected.md)
