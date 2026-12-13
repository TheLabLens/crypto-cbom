PRAGMA foreign_keys = ON;
CREATE TABLE b_object(atlas_object_id TEXT PRIMARY KEY NOT NULL);
CREATE TABLE core_coverage_68(
 network TEXT NOT NULL CHECK(network='eip155:1'), underlying TEXT PRIMARY KEY NOT NULL CHECK(underlying=lower(underlying) AND length(underlying)=42),
 node_id TEXT NOT NULL UNIQUE REFERENCES nodes, symbol TEXT NOT NULL, isFrozen INTEGER NOT NULL, freeze_block INTEGER NOT NULL,
 historical_asset_status TEXT NOT NULL, asset_status TEXT NOT NULL CHECK(asset_status IN ('verified','candidate','unresolved')),
 price_status TEXT NOT NULL, historical_quadrant TEXT NOT NULL, updated_quadrant TEXT NOT NULL,
 wraps_underlying TEXT, expiry TEXT, underlyingAsset TEXT, sy TEXT, yt TEXT, underlying_protocol_lead TEXT
);
CREATE TABLE asset_proofs(
 evidence_id TEXT PRIMARY KEY NOT NULL, underlying TEXT NOT NULL REFERENCES core_coverage_68 DEFERRABLE INITIALLY DEFERRED,
 hop TEXT NOT NULL, source_uri TEXT NOT NULL, raw_path TEXT NOT NULL, sha256 TEXT NOT NULL CHECK(length(sha256)=64),
 locator TEXT NOT NULL, observed_at TEXT, run_id TEXT REFERENCES runs, block_number INTEGER, block_hash TEXT,
 edge_id TEXT, upstream_evidence_id TEXT, evidence_grade TEXT NOT NULL,
 FOREIGN KEY(run_id,edge_id) REFERENCES edges, FOREIGN KEY(run_id,upstream_evidence_id) REFERENCES evidence,
 CHECK(observed_at IS NOT NULL OR block_number IS NOT NULL)
);
CREATE TABLE asset_roles(
 underlying TEXT NOT NULL REFERENCES core_coverage_68, role TEXT NOT NULL CHECK(role IN
 ('issuer','governance','wrapper','underlying_asset','protocol_share','native_protocol_asset')),
 atlas_object_id TEXT REFERENCES b_object, related_address TEXT, target_kind TEXT NOT NULL,
 verification_status TEXT NOT NULL CHECK(verification_status='verified'), evidence_ids TEXT NOT NULL,
 expiry TEXT, underlyingAsset TEXT, sy TEXT, yt TEXT, underlying_protocol_lead TEXT
);
CREATE UNIQUE INDEX b_role_key ON asset_roles(underlying,role,ifnull(atlas_object_id,''),ifnull(related_address,''));
CREATE TABLE asset_review_43(
 underlying TEXT PRIMARY KEY NOT NULL REFERENCES core_coverage_68, symbol TEXT NOT NULL, old_status TEXT NOT NULL,
 new_status TEXT NOT NULL, atlas_object_id TEXT REFERENCES b_object, primary_role TEXT, original_unfrozen INTEGER NOT NULL,
 formal_lead INTEGER NOT NULL, original_no_candidate INTEGER NOT NULL, candidate_name TEXT, project_id TEXT, registry_label TEXT,
 canonical_id TEXT, matched_targets TEXT, ecosystem_leads TEXT, implementation_addresses TEXT,
 review_note TEXT NOT NULL, checked_sources TEXT NOT NULL, evidence_ids TEXT NOT NULL, gap_reason TEXT, next_evidence TEXT
);
CREATE VIEW asset_unresolved AS SELECT * FROM asset_review_43 WHERE new_status IN ('candidate','unresolved');
CREATE TABLE project_repo_delta(
 delta_kind TEXT NOT NULL CHECK(delta_kind IN ('object_new','object_upgrade','repo_link')), atlas_object_id TEXT NOT NULL REFERENCES b_object,
 object_kind TEXT, display_name TEXT, parent_object_id TEXT REFERENCES b_object, formal_project_id TEXT, canonical_id TEXT,
 legacy_step3_node_id TEXT, cohort_name TEXT, in_main_graph_9 INTEGER, role_summary TEXT, official_url TEXT,
 verification_status TEXT NOT NULL, evidence_ids TEXT NOT NULL, gap_reason TEXT,
 repo_key TEXT, github_id INTEGER, repo_slug TEXT, previous_slugs TEXT, repo_url TEXT, cbom_repo_id TEXT, in_789_csv INTEGER,
 in_main_7 INTEGER, in_cohort_35 INTEGER, in_step2_12 INTEGER, repo_role TEXT, related_deployments TEXT, pinned_commit TEXT,
 deploy_match_grade TEXT CHECK(deploy_match_grade IN ('exact_bytecode','verified_source_match','official_registry_only','repo_level_only','unverified')),
 scan_action TEXT CHECK(scan_action IN ('reuse_existing_scan','defer')), scan_action_reason TEXT, fork_parent TEXT, repo_relations TEXT,
 CHECK((delta_kind='repo_link')=(repo_key IS NOT NULL)),
 CHECK(repo_key IS NULL OR (repo_slug IS NOT NULL AND scan_action IS NOT NULL AND deploy_match_grade IS NOT NULL AND
 repo_key=CASE WHEN github_id IS NULL THEN 'slug:'||lower(repo_slug) ELSE 'github:'||github_id END))
);
CREATE UNIQUE INDEX b_delta_key ON project_repo_delta(delta_kind,atlas_object_id,ifnull(repo_key,''));
