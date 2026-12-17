PRAGMA foreign_keys = ON;
CREATE TABLE repo_evidence (
 evidence_id TEXT PRIMARY KEY NOT NULL, source_uri TEXT NOT NULL, locator TEXT NOT NULL,
 raw_path TEXT NOT NULL, sha256 TEXT NOT NULL CHECK(length(sha256)=64),
 run_id TEXT, block_number INTEGER, block_hash TEXT, edge_id TEXT, upstream_evidence_id TEXT
);
CREATE TABLE project_map (
 atlas_object_id TEXT PRIMARY KEY NOT NULL, object_kind TEXT NOT NULL, display_name TEXT NOT NULL,
 parent_object_id TEXT REFERENCES project_map DEFERRABLE INITIALLY DEFERRED,
 formal_project_id TEXT UNIQUE, canonical_id TEXT, legacy_step3_node_id TEXT UNIQUE,
 cohort_name TEXT, in_main_graph_9 INTEGER NOT NULL CHECK(in_main_graph_9 IN (0,1)),
 role_summary TEXT NOT NULL, official_url TEXT, verification_status TEXT NOT NULL,
 evidence_ids TEXT NOT NULL, gap_reason TEXT
);
CREATE TABLE repository (
 repo_key TEXT PRIMARY KEY NOT NULL, github_id INTEGER UNIQUE, repo_slug TEXT NOT NULL COLLATE NOCASE UNIQUE,
 CHECK(repo_key=CASE WHEN github_id IS NULL THEN 'slug:'||lower(repo_slug) ELSE 'github:'||github_id END)
);
CREATE TABLE repo_map (
 atlas_object_id TEXT NOT NULL REFERENCES project_map, repo_key TEXT NOT NULL REFERENCES repository,
 github_id INTEGER, repo_slug TEXT NOT NULL, previous_slugs TEXT NOT NULL, repo_url TEXT NOT NULL, cbom_repo_id TEXT,
 in_789_csv INTEGER NOT NULL,in_main_7 INTEGER NOT NULL,in_cohort_35 INTEGER NOT NULL,in_step2_12 INTEGER NOT NULL,
 repo_role TEXT NOT NULL, related_deployments TEXT NOT NULL, pinned_commit TEXT,
 verification_status TEXT NOT NULL,deploy_match_grade TEXT NOT NULL CHECK(deploy_match_grade IN
 ('exact_bytecode','verified_source_match','official_registry_only','repo_level_only','unverified')),
 scan_action TEXT NOT NULL CHECK(scan_action IN ('reuse_existing_scan','targeted_rescan','defer')),
 scan_action_reason TEXT NOT NULL,evidence_ids TEXT NOT NULL,fork_parent TEXT,repo_relations TEXT NOT NULL,
 PRIMARY KEY(atlas_object_id,repo_key)
);
CREATE TABLE cohort_audit (
 cohort_name TEXT PRIMARY KEY NOT NULL,batch INTEGER NOT NULL,formal_project_ids TEXT NOT NULL,
 atlas_object_ids TEXT NOT NULL,registered_slugs TEXT NOT NULL,canonical_id TEXT,known_repos TEXT NOT NULL,
 contextual_catalog_ids TEXT NOT NULL,status TEXT NOT NULL,review_reason TEXT NOT NULL,evidence_ids TEXT NOT NULL
);
CREATE TABLE repo_gaps (
 gap_id TEXT PRIMARY KEY NOT NULL,atlas_object_id TEXT REFERENCES project_map,repo_key TEXT REFERENCES repository,
 reason TEXT NOT NULL,detail TEXT NOT NULL,evidence_ids TEXT NOT NULL
);
CREATE TABLE path_proofs (
 atlas_object_id TEXT NOT NULL REFERENCES project_map,underlying TEXT NOT NULL,channel TEXT NOT NULL,
 path_index INTEGER NOT NULL,hop INTEGER NOT NULL,evidence_id TEXT NOT NULL REFERENCES repo_evidence,
 PRIMARY KEY(atlas_object_id,underlying,channel,path_index,hop,evidence_id)
);
CREATE VIEW pending_cohort AS
 SELECT cohort_name,canonical_id,known_repos,contextual_catalog_ids,review_reason,evidence_ids
 FROM cohort_audit WHERE status='pending';
