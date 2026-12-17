SELECT p.run_id,p.subject_id,p.relation,p.object_id,p.asset_id,
       a.role,a.evidence_grade,r.network,r.block_number,r.block_hash,
       (SELECT group_concat(evidence_id,' ') FROM
         (SELECT evidence_id FROM edge_evidence x WHERE x.run_id=p.run_id
          AND x.edge_id=p.edge_id ORDER BY evidence_id)) AS evidence_ids
FROM published_edges p
JOIN runs r USING(run_id)
JOIN edge_attributes a USING(run_id,edge_id)
WHERE p.run_id=:run ORDER BY p.relation,p.edge_id;
