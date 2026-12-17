PRAGMA foreign_keys=ON;
CREATE TABLE object(id TEXT PRIMARY KEY,parent TEXT REFERENCES object DEFERRABLE INITIALLY DEFERRED,formal TEXT);
CREATE TABLE repo_scan_status(repo TEXT PRIMARY KEY,repo_key TEXT NOT NULL,commit_sha TEXT NOT NULL,repo_slug TEXT NOT NULL,in_cohort_35 INTEGER,in_main_7 INTEGER,in_expansion INTEGER,scan_action TEXT,status TEXT,manifest_paths TEXT, UNIQUE(repo_key,commit_sha));
CREATE TABLE path_evidence(evidence TEXT PRIMARY KEY,source_file TEXT NOT NULL,sha256 TEXT NOT NULL,locator TEXT NOT NULL,run_id TEXT,block_number INTEGER,edge_id TEXT);
CREATE TABLE binding(object TEXT REFERENCES object,repo TEXT REFERENCES repo_scan_status,deploy_match_grade TEXT,repo_role TEXT,evidence TEXT REFERENCES path_evidence,PRIMARY KEY(object,repo));
CREATE TABLE asset(underlying TEXT PRIMARY KEY,symbol TEXT);
CREATE TABLE exposure(underlying TEXT REFERENCES asset,channel TEXT,role TEXT,object TEXT REFERENCES object,evidence TEXT REFERENCES path_evidence,PRIMARY KEY(underlying,channel,role,object));
CREATE TABLE algorithm(algo_id TEXT PRIMARY KEY);
CREATE TABLE library_primitives(package_purl TEXT,algo_id TEXT REFERENCES algorithm,confidence TEXT,evidence TEXT REFERENCES path_evidence,PRIMARY KEY(package_purl,algo_id,evidence));
CREATE TABLE repo_dependencies(repo TEXT REFERENCES repo_scan_status,manifest_path TEXT,package_purl TEXT,version TEXT,dep_type TEXT,is_dev_dep INTEGER CHECK(is_dev_dep IN(0,1)),path_scope TEXT,scope TEXT,evidence TEXT REFERENCES path_evidence,PRIMARY KEY(evidence));
CREATE TABLE dependency_edge(repo TEXT REFERENCES repo_scan_status,manifest_path TEXT,parent_purl TEXT,child_purl TEXT,evidence TEXT REFERENCES path_evidence,PRIMARY KEY(repo,manifest_path,parent_purl,child_purl));
CREATE TABLE finding(repo TEXT REFERENCES repo_scan_status,path TEXT,line INTEGER,tier TEXT,rule_id TEXT,algo_id TEXT REFERENCES algorithm,scope TEXT,confidence TEXT,vendored INTEGER,evidence TEXT PRIMARY KEY REFERENCES path_evidence);
CREATE TABLE reach(finding TEXT REFERENCES finding(evidence),method TEXT,reachable INTEGER,entry_unit TEXT,evidence TEXT PRIMARY KEY REFERENCES path_evidence);
CREATE TABLE project_fact(project TEXT,track TEXT,algo_id TEXT REFERENCES algorithm,evidence TEXT PRIMARY KEY REFERENCES path_evidence);
CREATE TABLE scan_gaps(repo TEXT REFERENCES repo_scan_status,reason TEXT,detail TEXT,PRIMARY KEY(repo,reason,detail));
CREATE TABLE cross_layer_paths(sample TEXT,step INTEGER,source TEXT,target TEXT,relation TEXT,scope TEXT,grade TEXT,status TEXT,commit_sha TEXT,evidence TEXT REFERENCES path_evidence,PRIMARY KEY(sample,step,evidence));
CREATE VIEW object_repo AS
 SELECT object,repo,'direct' AS association FROM binding
 UNION SELECT o.parent,b.repo,'child_repository' FROM object o JOIN binding b ON b.object=o.id WHERE o.parent IS NOT NULL
 UNION SELECT o.id,b.repo,'parent_repository' FROM object o JOIN binding b ON b.object=o.parent;
CREATE VIEW repo_scope AS SELECT repo,package_purl,CASE WHEN count(distinct scope)>1 THEN 'mixed' ELSE min(scope) END scope FROM repo_dependencies GROUP BY repo,package_purl;
CREATE VIEW object_scope AS SELECT b.object,d.package_purl,CASE WHEN count(distinct scope)>1 THEN 'mixed' ELSE min(scope) END scope FROM binding b JOIN repo_dependencies d USING(repo) GROUP BY b.object,d.package_purl;
CREATE VIEW reverse_signal AS
 SELECT repo,package_purl AS signal,1 AS all_scope,max(scope='confirmed_non_dev') AS strict FROM repo_dependencies WHERE package_purl='pkg:npm/tweetnacl' GROUP BY repo,signal
 UNION ALL SELECT repo,algo_id,1,max(strict) FROM (
 SELECT repo,algo_id,scope='confirmed_non_dev' AS strict FROM repo_dependencies JOIN library_primitives USING(package_purl) WHERE algo_id='keccak-256'
 UNION ALL SELECT repo,algo_id,(scope='production' AND path LIKE '%.sol' AND tier='T3' AND rule_id='api.keccak256' AND vendored=0) FROM finding WHERE algo_id='keccak-256') GROUP BY repo,algo_id;
CREATE VIEW reverse_exposure AS SELECT DISTINCT s.signal,s.repo,o.object,o.association,e.channel,e.underlying,s.strict FROM reverse_signal s JOIN object_repo o USING(repo) JOIN exposure e USING(object) WHERE e.channel!='price' OR o.association='direct';
CREATE TABLE upstream_proof(catalog TEXT,source_id TEXT,underlying TEXT,grade TEXT,evidence TEXT REFERENCES path_evidence,PRIMARY KEY(catalog,source_id));
CREATE TABLE support(statement TEXT REFERENCES path_evidence,proof TEXT REFERENCES path_evidence,PRIMARY KEY(statement,proof));
