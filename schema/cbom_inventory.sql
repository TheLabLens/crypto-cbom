-- SQLite v1 prototype, separate from dist/crypto_cbom.sqlite. Enable FKs per connection.
PRAGMA foreign_keys = ON;
BEGIN;
CREATE TABLE asset (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL,
  label TEXT NOT NULL,
  attributes TEXT NOT NULL DEFAULT '{}' CHECK(json_type(attributes)='object')
);
CREATE TABLE inventory (
  id TEXT PRIMARY KEY NOT NULL,
  profile TEXT NOT NULL CHECK(profile IN ('contract','program')),
  root TEXT NOT NULL REFERENCES asset,
  snapshot TEXT NOT NULL CHECK(json_type(snapshot)='object'),
  scanner TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('partial','complete','failed'))
);
CREATE TABLE dependency (
  inventory_id TEXT NOT NULL REFERENCES inventory,
  edge_id TEXT NOT NULL,
  src TEXT NOT NULL REFERENCES asset,
  relation TEXT NOT NULL,
  dst TEXT NOT NULL REFERENCES asset,
  scope TEXT NOT NULL CHECK(scope IN ('production','build','dev','test','docs','example','unknown')),
  reach TEXT NOT NULL CHECK(reach IN ('unknown','reachable','unreachable','observed')),
  review TEXT NOT NULL CHECK(review IN ('candidate','verified','rejected')),
  context TEXT NOT NULL DEFAULT '{}' CHECK(json_type(context)='object'),
  PRIMARY KEY(inventory_id,edge_id)
);
CREATE INDEX forward_edges ON dependency(inventory_id,src,relation);
CREATE INDEX reverse_edges ON dependency(dst,relation,inventory_id);
CREATE TABLE proof (
  inventory_id TEXT NOT NULL,
  edge_id TEXT NOT NULL,
  method TEXT NOT NULL,
  source TEXT NOT NULL,
  locator TEXT NOT NULL,
  PRIMARY KEY(inventory_id,edge_id,method,source,locator),
  FOREIGN KEY(inventory_id,edge_id) REFERENCES dependency
);
CREATE TABLE coverage (
  inventory_id TEXT NOT NULL REFERENCES inventory,
  unit TEXT NOT NULL,
  stage TEXT NOT NULL,
  result TEXT NOT NULL CHECK(result IN ('hit','zero','partial','failed','skipped','unsupported')),
  reason TEXT,
  PRIMARY KEY(inventory_id,unit,stage)
);
CREATE VIEW evidenced_edges AS
SELECT d.* FROM dependency d JOIN inventory i ON i.id=d.inventory_id
WHERE i.status!='failed' AND d.review='verified'
AND EXISTS (SELECT 1 FROM proof p WHERE p.inventory_id=d.inventory_id AND p.edge_id=d.edge_id);

-- Structural closure only. UNION deduplicates cycles within a root.
CREATE VIEW inventory_members AS
WITH RECURSIVE walk(inventory_id,asset_id) AS (
  SELECT id,root FROM inventory WHERE status!='failed'
  UNION
  SELECT w.inventory_id,e.dst FROM walk w JOIN evidenced_edges e
    ON e.inventory_id=w.inventory_id AND e.src=w.asset_id
  WHERE e.relation!='interacts_with'
)
SELECT i.id AS inventory_id,i.profile,i.root,i.status,a.id AS asset_id,a.kind,a.label
FROM walk w JOIN inventory i ON i.id=w.inventory_id JOIN asset a ON a.id=w.asset_id;
CREATE VIEW contract_cbom AS SELECT * FROM inventory_members WHERE profile='contract';
CREATE VIEW program_cbom AS SELECT * FROM inventory_members WHERE profile='program';
COMMIT;
