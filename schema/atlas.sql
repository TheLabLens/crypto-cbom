-- Independent SQLite store for evidence-backed application snapshots.
PRAGMA foreign_keys = ON;
BEGIN;
CREATE TABLE IF NOT EXISTS runs (
    run_id TEXT PRIMARY KEY NOT NULL,
    network TEXT NOT NULL,
    block_number INTEGER NOT NULL,
    block_hash TEXT NOT NULL,
    observed_at TEXT NOT NULL,
    manifest_path TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('running','incomplete','complete'))
);
CREATE TABLE IF NOT EXISTS nodes (
    node_id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL,
    label TEXT NOT NULL,
    network TEXT,
    address TEXT,
    CHECK (address IS NULL OR network IS NOT NULL),
    UNIQUE (network, address)
);
CREATE TABLE IF NOT EXISTS evidence (
    run_id TEXT NOT NULL REFERENCES runs,
    evidence_id TEXT NOT NULL,
    source_uri TEXT NOT NULL,
    locator TEXT NOT NULL,
    raw_path TEXT NOT NULL,
    sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
    PRIMARY KEY (run_id, evidence_id)
);
CREATE TABLE IF NOT EXISTS edges (
    run_id TEXT NOT NULL REFERENCES runs,
    edge_id TEXT NOT NULL,
    subject_id TEXT NOT NULL REFERENCES nodes,
    relation TEXT NOT NULL,
    object_id TEXT NOT NULL REFERENCES nodes,
    asset_id TEXT REFERENCES nodes,
    review TEXT NOT NULL CHECK (review IN ('candidate','verified','rejected')),
    CHECK (relation <> 'uses_oracle' OR asset_id IS NOT NULL),
    PRIMARY KEY (run_id, edge_id)
);
CREATE TABLE IF NOT EXISTS edge_evidence (
    run_id TEXT NOT NULL,
    edge_id TEXT NOT NULL,
    evidence_id TEXT NOT NULL,
    PRIMARY KEY (run_id, edge_id, evidence_id),
    FOREIGN KEY (run_id, edge_id) REFERENCES edges,
    FOREIGN KEY (run_id, evidence_id) REFERENCES evidence
);
CREATE VIEW IF NOT EXISTS published_edges AS
SELECT e.* FROM edges e JOIN runs r USING (run_id)
WHERE r.status = 'complete' AND e.review = 'verified'
AND EXISTS (SELECT 1 FROM edge_evidence x
            WHERE x.run_id = e.run_id AND x.edge_id = e.edge_id);
COMMIT;
