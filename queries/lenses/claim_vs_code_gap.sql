-- lens_id: claim_vs_code_gap
-- title: 声明与代码差异
-- description: 对照已收录的文档声明与依赖扫描；差异反映当前证据覆盖范围。
-- title_en: Claim vs code gap
-- description_en: Project and primitive pairs supported by only one evidence track: documented but not found in code, or found in code but never documented.
-- theme: warning
WITH gaps AS (
  SELECT project_id, algo_id,
         CASE status WHEN 'claimed_only' THEN '仅见文档声明' ELSE '仅见代码依赖' END AS finding
  FROM v_claim_vs_detected WHERE status <> 'both'
)
SELECT 'project' AS node_type, project_id AS node_id, finding || ' · ' || algo_id AS reason FROM gaps
UNION ALL
SELECT 'algorithm', algo_id, finding || ' · ' || project_id FROM gaps;
