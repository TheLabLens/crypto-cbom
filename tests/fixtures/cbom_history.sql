-- Narrow fixture covering only go.mod's blst declaration. Recording times are illustrative.
BEGIN;
INSERT INTO history_track VALUES
 ('r','chain','ronin','ronin-chain/ronin','go.mod#blst','first-parent','source','node client');
INSERT INTO asset(id,kind,label) VALUES
 ('r1','module','Ronin before'),('r2','module','Ronin after'),
 ('b1','package','blst v0.3.11'),('b2','package','blst v0.3.14');
INSERT INTO inventory VALUES
 ('i1','program','r1','{"commit":"946a1dce3f3b15c8ca7570b7466eaf93cc42e220"}','go-decl-v1','complete'),
 ('i2','program','r2','{"commit":"cff6a75f064937b421f1e472f64755b8b84819ff"}','go-decl-v1','complete');
INSERT INTO observation VALUES
 ('r',1,'i1','946a1dce3f3b15c8ca7570b7466eaf93cc42e220','2025-02-25T06:50:20Z','2026-12-24T00:00:00Z'),
 ('r',2,'i2','cff6a75f064937b421f1e472f64755b8b84819ff','2025-02-25T06:50:58Z','2026-12-24T00:00:00Z');
INSERT INTO dependency VALUES
 ('i1','d','r1','declares','b1','unknown','unknown','verified','{}'),
 ('i2','d','r2','declares','b2','unknown','unknown','verified','{}');
INSERT INTO proof VALUES
 ('i1','d','manifest','go.mod','82'),('i2','d','manifest','go.mod','82');
INSERT INTO coverage VALUES
 ('i1','@root','declared','hit',NULL),('i2','@root','declared','hit',NULL);
INSERT INTO package_fact VALUES
 ('i1','d','declared','go.mod#blst','go:github.com/supranational/blst','v0.3.11'),
 ('i2','d','declared','go.mod#blst','go:github.com/supranational/blst','v0.3.14');
COMMIT;
