WITH p AS (SELECT * FROM published_edges WHERE run_id=:current),
proof AS (SELECT edge_id, json_group_array(evidence_id) ids FROM
 (SELECT * FROM edge_evidence WHERE run_id=:current ORDER BY evidence_id) GROUP BY edge_id)
SELECT m.subject_id AS project, c.subject_id AS market, r.network, a.role, n.address,
 ni.address AS implementation, se.locator AS verified_contract,
 repo.label AS registry_repository, book.source_uri AS registry_source, book.raw_path AS registry_file,
 (SELECT count(*) FROM p l WHERE l.subject_id=c.subject_id AND l.relation='lists_asset') AS reserve_count,
 CASE WHEN c.subject_id='market:aave-v3:eip155:1:core' THEN '全量登记及生态关联'
 ELSE '全量登记、aToken 与一级价格源配置' END AS asset_coverage,
 r.run_id,r.block_number,r.block_hash,cp.ids AS component_evidence_ids,
 ip.ids AS implementation_evidence_ids, rp.ids AS repository_evidence_ids
FROM p c JOIN runs r USING(run_id) JOIN edge_attributes a USING(run_id,edge_id)
JOIN nodes n ON n.node_id=c.object_id JOIN proof cp ON cp.edge_id=c.edge_id
JOIN p d ON d.subject_id=c.object_id AND d.relation='deployed_on' AND d.object_id=r.network
JOIN p m ON m.relation='has_market' AND m.object_id=c.subject_id
JOIN p hr ON hr.subject_id=c.subject_id AND hr.relation='has_repository'
JOIN nodes repo ON repo.node_id=hr.object_id JOIN proof rp ON rp.edge_id=hr.edge_id
JOIN edge_evidence re ON re.run_id=hr.run_id AND re.edge_id=hr.edge_id
JOIN evidence book ON book.run_id=re.run_id AND book.evidence_id=re.evidence_id AND book.locator LIKE 'library %'
LEFT JOIN p i ON i.subject_id=c.object_id AND i.relation='has_implementation'
LEFT JOIN nodes ni ON ni.node_id=i.object_id LEFT JOIN proof ip ON ip.edge_id=i.edge_id
LEFT JOIN evidence se ON se.run_id=c.run_id AND se.evidence_id='src:'||n.address
WHERE c.relation='has_component' ORDER BY market,a.role
