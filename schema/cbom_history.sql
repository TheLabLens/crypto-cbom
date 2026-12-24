-- SQLite extension. Load after cbom_inventory.sql in the same database.
PRAGMA foreign_keys = ON;
BEGIN;
CREATE TABLE history_track (
  id TEXT NOT NULL PRIMARY KEY,
  category TEXT NOT NULL CHECK(category IN ('chain','project_contract','project_offchain')),
  project TEXT NOT NULL,
  repo TEXT NOT NULL,
  unit TEXT NOT NULL,
  stream TEXT NOT NULL,
  build_config TEXT NOT NULL,
  classification_source TEXT NOT NULL,
  UNIQUE(category,project,repo,unit,stream,build_config)
);
CREATE TABLE observation (
  track TEXT NOT NULL REFERENCES history_track,
  seq INTEGER NOT NULL CHECK(seq>=0),
  inventory_id TEXT NOT NULL REFERENCES inventory,
  revision TEXT NOT NULL,
  effective_at TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  PRIMARY KEY(track,seq),
  UNIQUE(track,inventory_id)
);
-- One slot per logical dependency occurrence, independent of the selected version.
CREATE TABLE package_fact (
  inventory_id TEXT NOT NULL,
  edge_id TEXT NOT NULL,
  stage TEXT NOT NULL CHECK(stage IN ('declared','resolved','built','deployed')),
  slot TEXT NOT NULL,
  package_key TEXT NOT NULL,
  version_spec TEXT NOT NULL,
  PRIMARY KEY(inventory_id,stage,slot),
  FOREIGN KEY(inventory_id,edge_id) REFERENCES dependency
);
CREATE TABLE upstream_release (
  package_key TEXT NOT NULL,
  version TEXT NOT NULL,
  published_at TEXT NOT NULL,
  source TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  PRIMARY KEY(package_key,version,source,recorded_at)
);
CREATE VIEW package_history AS
SELECT t.category,t.project,t.repo,t.unit,o.*,i.status,i.scanner,
       f.stage,f.slot,f.package_key,f.version_spec,e.scope,e.dst,e.edge_id
FROM history_track t JOIN observation o ON o.track=t.id
JOIN inventory i ON i.id=o.inventory_id
JOIN package_fact f ON f.inventory_id=i.id
JOIN evidenced_edges e ON e.inventory_id=i.id AND e.edge_id=f.edge_id
JOIN inventory_members m ON m.inventory_id=i.id AND m.asset_id=e.src
WHERE e.relation IN ('declares','depends_on','links','bundles');
CREATE VIEW chain_packages AS SELECT * FROM package_history WHERE category='chain';
CREATE VIEW contract_packages AS SELECT * FROM package_history WHERE category='project_contract';
CREATE VIEW offchain_packages AS SELECT * FROM package_history WHERE category='project_offchain';

-- Only compare adjacent observations, including failed scans in the sequence.
CREATE VIEW package_changes AS
WITH pairs AS (
  SELECT a.track,a.seq AS old_seq,b.seq AS new_seq,
         a.inventory_id AS old_inventory,b.inventory_id AS new_inventory,
         a.revision AS old_revision,b.revision AS new_revision,
         a.effective_at AS old_time,b.effective_at AS new_time,
         (i.status='complete' AND j.status='complete' AND i.scanner=j.scanner
          AND i.profile=j.profile) AS comparable
  FROM observation a JOIN observation b ON b.track=a.track AND b.seq=a.seq+1
  JOIN inventory i ON i.id=a.inventory_id JOIN inventory j ON j.id=b.inventory_id
), slots AS (
  SELECT p.*,h.stage,h.slot FROM pairs p JOIN package_history h
    ON h.track=p.track AND h.seq IN (p.old_seq,p.new_seq)
  GROUP BY p.track,p.old_seq,h.stage,h.slot
)
SELECT s.*,a.package_key AS old_package,b.package_key AS new_package,
       a.version_spec AS old_version,b.version_spec AS new_version,
       a.edge_id AS old_edge,b.edge_id AS new_edge,
       CASE WHEN NOT s.comparable OR EXISTS (
            SELECT 1 FROM package_fact f WHERE f.inventory_id IN (s.old_inventory,s.new_inventory)
            AND f.stage=s.stage AND f.slot=s.slot AND NOT EXISTS (
              SELECT 1 FROM package_history h WHERE h.track=s.track
              AND h.inventory_id=f.inventory_id AND h.stage=f.stage AND h.slot=f.slot
            )) OR
            (SELECT count(*) FROM coverage c
             WHERE c.inventory_id IN (s.old_inventory,s.new_inventory)
               AND c.unit='@root' AND c.stage=s.stage AND c.result IN ('hit','zero'))!=2
            THEN 'unknown'
            WHEN a.slot IS NULL THEN 'added'
            WHEN b.slot IS NULL THEN 'removed'
            WHEN a.package_key!=b.package_key THEN 'replaced'
            WHEN a.version_spec!=b.version_spec THEN 'version_changed'
            WHEN a.scope!=b.scope THEN 'scope_changed'
            ELSE 'resolution_changed' END AS change_kind
FROM slots s LEFT JOIN package_history a
  ON a.track=s.track AND a.seq=s.old_seq AND a.stage=s.stage AND a.slot=s.slot
LEFT JOIN package_history b
  ON b.track=s.track AND b.seq=s.new_seq AND b.stage=s.stage AND b.slot=s.slot
WHERE a.package_key IS NOT b.package_key OR a.version_spec IS NOT b.version_spec
   OR a.scope IS NOT b.scope OR a.dst IS NOT b.dst;
COMMIT;
