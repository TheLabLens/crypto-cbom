-- lens_id: quantum_shor
-- title: Shor 量子风险
-- description: 标出目录中量子状态为 vulnerable_shor 的原语及其依赖方。
-- title_en: Shor quantum risk
-- description_en: Primitives marked vulnerable_shor and the projects that depend on them.
-- theme: danger
SELECT 'algorithm' AS node_type, algo_id AS node_id, '量子状态标记为 vulnerable_shor' AS reason
FROM algorithms WHERE quantum_status = 'vulnerable_shor';
