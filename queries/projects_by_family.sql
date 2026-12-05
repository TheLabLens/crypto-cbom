SELECT family, COUNT(*) AS project_count FROM (
    SELECT DISTINCT project_id, family FROM v_project_detected_algos
) detected GROUP BY family ORDER BY family;
