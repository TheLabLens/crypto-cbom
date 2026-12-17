WITH RECURSIVE
p AS (SELECT e.*,a.role FROM published_edges e JOIN edge_attributes a USING(run_id,edge_id)
      WHERE e.run_id IN (:current,:trace)),
core AS (SELECT * FROM p WHERE run_id=:current AND subject_id='market:aave-v3:eip155:1:core' AND relation='lists_asset'),
-- Trace paths retain their original observation run. Require matching current oracle roots.
walk(asset,node,channel,path,visited) AS (
 SELECT object_id,object_id,'asset',json_array(), '|'||object_id||'|' FROM core
 UNION ALL
 SELECT cur.asset_id,cur.object_id,'price',json_array(cur.edge_id,t.edge_id),'|'||cur.object_id||'|'
 FROM p cur JOIN p t USING(subject_id,relation,object_id,asset_id)
 JOIN core ON core.object_id=cur.asset_id AND core.subject_id=cur.subject_id
 WHERE cur.run_id=:current AND t.run_id=:trace AND cur.relation='uses_oracle'
 UNION ALL
 SELECT w.asset,e.object_id,w.channel,json_insert(path,'$[#]',e.edge_id),visited||e.object_id||'|'
 FROM walk w JOIN p e ON e.subject_id=w.node AND e.run_id=:trace
 WHERE (e.relation='has_implementation' OR e.relation=CASE channel WHEN 'asset' THEN 'wraps_asset' ELSE 'reads_feed' END)
 AND instr(visited,'|'||e.object_id||'|')=0
),
links AS (
 SELECT w.asset,w.channel,e.relation,e.role,e.object_id AS party,e.run_id AS proof_run,
 json_insert(path,'$[#]',e.edge_id) AS path FROM walk w JOIN p e ON e.subject_id=w.node
 JOIN nodes n ON n.node_id=e.object_id AND n.kind IN ('organization','project')
 WHERE (w.channel='asset' OR e.role='data_feed') AND e.relation IN ('issued_by','provided_by') AND (e.run_id=:trace OR (w.channel='asset' AND w.node=w.asset))
 UNION ALL
 SELECT c.object_id,'wrapper',e.relation,e.role,e.object_id,e.run_id,json_array(e.edge_id)
 FROM core c JOIN p e ON e.subject_id=c.object_id AND e.run_id=:trace AND e.relation='wraps_asset'
),
relations AS (SELECT asset,channel,relation,role,party,proof_run,json_group_array(json(path)) AS paths
 FROM (SELECT DISTINCT * FROM links ORDER BY asset,channel,party,path)
 GROUP BY asset,channel,relation,role,party,proof_run),
rows AS (SELECT * FROM relations UNION ALL
 SELECT object_id,'asset',NULL,NULL,NULL,NULL,NULL FROM core c
 WHERE NOT EXISTS (SELECT 1 FROM relations l WHERE l.asset=c.object_id AND l.channel='asset'))
SELECT n.address AS underlying,COALESCE(s.symbol,n.address) AS symbol,core.run_id AS listing_run,
 r.block_hash AS listing_block_hash,core.edge_id AS listing_edge,rows.channel,
 rows.relation,rows.role,rows.party,n2.label AS related_party,
 CASE WHEN rows.party IS NULL THEN 'unresolved' ELSE 'verified' END AS status,
 rows.proof_run,pr.block_hash AS relation_block_hash,rows.paths AS path_edge_ids
FROM core JOIN nodes n ON n.node_id=core.object_id JOIN runs r ON r.run_id=core.run_id
LEFT JOIN rows ON rows.asset=core.object_id LEFT JOIN nodes n2 ON n2.node_id=rows.party
LEFT JOIN runs pr ON pr.run_id=rows.proof_run
LEFT JOIN reserve_snapshots s ON s.market_id=core.subject_id AND s.underlying=core.object_id AND s.run_id=:registration
ORDER BY n.address,rows.channel,rows.relation,rows.party
