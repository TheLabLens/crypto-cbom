CREATE TABLE IF NOT EXISTS node_attributes(
 run_id TEXT REFERENCES runs, node_id TEXT REFERENCES nodes, properties TEXT NOT NULL,
 PRIMARY KEY(run_id,node_id));
CREATE TABLE IF NOT EXISTS edge_attributes(
 run_id TEXT, edge_id TEXT, role TEXT, evidence_grade TEXT NOT NULL CHECK(evidence_grade IN
 ('onchain_state','verified_source','official_registry','official_docs','candidate_heuristic')),
 PRIMARY KEY(run_id,edge_id), FOREIGN KEY(run_id,edge_id) REFERENCES edges);
CREATE TABLE IF NOT EXISTS observations(
 run_id TEXT, evidence_id TEXT, block_hash TEXT NOT NULL, method TEXT NOT NULL, params TEXT NOT NULL,
 PRIMARY KEY(run_id,evidence_id), FOREIGN KEY(run_id,evidence_id) REFERENCES evidence);
CREATE TABLE IF NOT EXISTS reserve_snapshots(
 run_id TEXT REFERENCES runs, market_id TEXT REFERENCES nodes, underlying TEXT REFERENCES nodes,
 symbol TEXT NOT NULL, decimals INTEGER NOT NULL, isActive INTEGER NOT NULL,
 isFrozen INTEGER NOT NULL, isPaused INTEGER NOT NULL, configuration TEXT NOT NULL,
 aToken TEXT, variableDebtToken TEXT, stableDebtToken TEXT, price_source TEXT,
 evidence_ids TEXT NOT NULL, PRIMARY KEY(run_id,market_id,underlying));
CREATE TABLE IF NOT EXISTS repository_registry(
 run_id TEXT REFERENCES runs, github_id INTEGER NOT NULL, owner TEXT NOT NULL, slug TEXT NOT NULL,
 url TEXT NOT NULL, observed_at TEXT NOT NULL, party TEXT, purpose TEXT, cbom_repo_id TEXT,
 listed_in_csv INTEGER, PRIMARY KEY(run_id,github_id));
CREATE TABLE IF NOT EXISTS asset_screening(
 run_id TEXT REFERENCES runs, underlying TEXT REFERENCES nodes, status TEXT NOT NULL
 CHECK(status IN ('candidate','unresolved')), details TEXT NOT NULL, PRIMARY KEY(run_id,underlying));
CREATE TABLE IF NOT EXISTS trace_evidence_attributes(
 run_id TEXT, evidence_id TEXT, grade TEXT NOT NULL CHECK(grade IN
 ('onchain_state','verified_source','official_registry','official_docs','candidate_heuristic')),
 source_path TEXT, runtime_match TEXT, result_json TEXT NOT NULL,
 PRIMARY KEY(run_id,evidence_id), FOREIGN KEY(run_id,evidence_id) REFERENCES evidence);
