-- Fixed cohort and disjoint expansion
SELECT in_cohort_35,in_main_7,scan_action,status,count(*) FROM repo_scan_status GROUP BY 1,2,3,4;
SELECT in_cohort_35,count(DISTINCT repo),count(DISTINCT package_purl),count(DISTINCT algo_id)
FROM repo_scan_status JOIN repo_dependencies USING(repo) LEFT JOIN library_primitives USING(package_purl) GROUP BY 1;
-- Scope is exclusive at project/PURL grain. Versions inherit that PURL's project classification.
WITH fixed_scope AS (SELECT b.object,d.package_purl,CASE WHEN count(DISTINCT scope)>1 THEN 'mixed' ELSE min(scope) END scope FROM repo_dependencies d JOIN repo_scan_status r USING(repo) JOIN binding b USING(repo) WHERE r.in_main_7 GROUP BY 1,2), tagged AS (
 SELECT DISTINCT b.object,d.package_purl,d.version,s.scope FROM repo_dependencies d
 JOIN binding b USING(repo) JOIN repo_scan_status r USING(repo) JOIN fixed_scope s USING(object,package_purl)
 WHERE r.in_main_7
), observed AS (
 SELECT * FROM tagged UNION ALL SELECT object,package_purl,version,'all' FROM tagged
), members AS (
 SELECT DISTINCT object,scope,'PURL' AS grain,package_purl AS value FROM observed
 UNION SELECT object,scope,'PURL/version',json_array(package_purl,version) FROM observed
 UNION SELECT object,scope,'primitive',algo_id FROM observed JOIN library_primitives USING(package_purl)
), sets AS (
 SELECT scope,grain,value,max(object='proj:aave-v3') a,max(object='proj:lido') l FROM members GROUP BY 1,2,3
) SELECT scope,grain,sum(a) aave,sum(l) lido,sum(a*l) shared,count(*) total FROM sets GROUP BY 1,2 ORDER BY 1,2;
SELECT repo_slug,manifest_path,version,dep_type,is_dev_dep,scope FROM repo_dependencies JOIN repo_scan_status USING(repo)
 WHERE in_main_7 AND package_purl='pkg:npm/tweetnacl';
SELECT repo_slug,manifest_path,parent_purl,child_purl FROM dependency_edge JOIN repo_scan_status USING(repo)
 WHERE in_main_7 AND child_purl='pkg:npm/tweetnacl';
SELECT signal,repo,object,association,channel,symbol,underlying,strict FROM reverse_exposure JOIN asset USING(underlying) ORDER BY 1,2,3,4,5,7;
SELECT sample,step,source,target,relation,status,scope,grade,commit_sha,run_id,block_number,edge_id,source_file,locator FROM cross_layer_paths JOIN path_evidence USING(evidence) ORDER BY sample,step,evidence;
-- 75 mapped and 80 multi-track primitives. Project claims have no repo attribution.
WITH cohort AS (SELECT repo FROM repo_scan_status WHERE in_cohort_35), facts AS (
 SELECT algo_id,'lib_algorithm_map' track FROM cohort JOIN repo_dependencies USING(repo) JOIN library_primitives USING(package_purl)
 UNION SELECT algo_id,'code_findings' FROM cohort JOIN finding USING(repo)
 UNION SELECT algo_id,track FROM project_fact WHERE project IN
 (SELECT formal FROM cohort JOIN binding USING(repo) JOIN object ON object.id=binding.object)
) SELECT count(DISTINCT CASE WHEN track='lib_algorithm_map' THEN algo_id END) mapped,count(DISTINCT algo_id) multi_track FROM facts;
