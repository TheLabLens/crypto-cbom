SELECT p.run_id,r.block_hash,p.edge_id,e.evidence_id,e.source_uri,e.locator,e.raw_path,e.sha256
FROM published_edges p JOIN runs r USING(run_id) JOIN edge_evidence x USING(run_id,edge_id)
JOIN evidence e USING(run_id,evidence_id)
WHERE p.run_id IN (:current,:trace,:registration)
ORDER BY p.run_id,p.edge_id,e.evidence_id
