[graph.json](graph.json) 包含项目、仓库、加密库和算法四层节点与对应证据边。运行 `make export-graph` 可从正式数据重建此文件，并刷新前端使用的三列图谱和 SQL 透镜快照。

`make build-db` 在本目录生成可本地查询的 `crypto_cbom.duckdb` 和 `crypto_cbom.sqlite`。
