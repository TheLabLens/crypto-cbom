-- lens_id: single_point_libs
-- title: 单点依赖库
-- description: 汇总至少五个不同项目共同依赖的加密库。
-- title_en: Shared single points
-- description_en: Crypto libraries that at least five different projects depend on.
-- theme: info
SELECT 'crypto_lib' AS node_type, d.package_purl AS node_id,
       '被 ' || count(DISTINCT r.project_id) || ' 个项目依赖' AS reason
FROM repo_lib_deps d JOIN repositories r USING (repo_id)
GROUP BY d.package_purl HAVING count(DISTINCT r.project_id) >= 5;
