-- lens_id: ai_math_watch
-- title: AI 数学难题前沿关注
-- description: 追踪格、配对与代数友好哈希原语，供研究者复核数学与符号推理进展。
-- title_en: Frontier math watch
-- description_en: Primitives classified as parameter-sensitive or under exploratory watch.
-- theme: warning
SELECT 'algorithm' AS node_type, algo_id AS node_id,
       concat_ws(' · ', ai_math_status, math_assumption, risk_tags) AS reason
FROM algorithms
WHERE ai_math_status IN ('parameter_sensitive', 'exploratory_watch');
