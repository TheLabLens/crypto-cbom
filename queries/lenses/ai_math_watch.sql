-- lens_id: ai_math_watch
-- title: AI 数学难题前沿关注
-- description: 追踪格、配对与代数友好哈希原语，供研究者复核数学与符号推理进展。
-- title_en: Frontier math watch
-- description_en: Primitives whose hardness assumptions or tags involve lattices, pairings or algebraic hashes, and the projects that use them.
-- theme: warning
SELECT 'algorithm' AS node_type, algo_id AS node_id,
       concat_ws(' · ', '前沿关注', math_assumption, risk_tags) AS reason
FROM algorithms
WHERE regexp_matches(lower(coalesce(math_assumption, '')), 'lattice|lwe|(^|-)sis$|pairing|algebraic[- ]hash')
   OR regexp_matches(lower(coalesce(risk_tags, '')), '(^|[^a-z0-9_])(ai_math_watch|lattice|pairing|algebraic[-_]hash)([^a-z0-9_]|$)');
