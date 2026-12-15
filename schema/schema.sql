-- 1. 项目表
CREATE TABLE IF NOT EXISTS projects (
    project_id TEXT NOT NULL PRIMARY KEY,          -- 唯一标识，如 'ethereum', 'solana', 'zksync'
    name TEXT NOT NULL,
    category TEXT NOT NULL,               -- L1 / L2 / ZK / Wallet / Bridge / Privacy / Infra
    ecosystem TEXT,                       -- 所属大生态，如 'Ethereum', 'Cosmos', 'Bitcoin'
    website_url TEXT,
    docs_url TEXT,
    github_org TEXT,
    description TEXT,
    updated_at TEXT
);

-- 2. 仓库与组件表（解决一个项目下多个核心组件的问题）
CREATE TABLE IF NOT EXISTS repositories (
    repo_id TEXT NOT NULL PRIMARY KEY,             -- 项目文件中登记的全局仓库 ID
    project_id TEXT NOT NULL REFERENCES projects(project_id),
    repo_url TEXT NOT NULL,
    role TEXT NOT NULL,                   -- node / execution_client / consensus_client / prover / sdk / contracts / wallet / other
    primary_lang TEXT,                    -- Rust / Go / TypeScript / C++ / Solidity
    default_branch TEXT,
    last_commit_sha TEXT,
    stars INTEGER,
    is_active INTEGER CHECK (is_active IN (0, 1)),
    -- User-facing repository purpose; explicit in YAML or derived from role by validate.derive_purpose.
    purpose TEXT NOT NULL CHECK (purpose IN ('node_client','contracts','sdk','wallet','key_management',
                                             'proof_system','crypto_library','service','other')),
    notes TEXT                            -- why a fork is included, or other curation notes
);

-- 3. 密码学算法原语标准表
CREATE TABLE IF NOT EXISTS algorithms (
    algo_id TEXT NOT NULL PRIMARY KEY,             -- 如 'ecdsa-secp256k1', 'bls-bls12-381', 'groth16-bn254', 'ml-dsa-65'
    name TEXT NOT NULL,                   -- 如 'ECDSA (secp256k1)'
    family TEXT NOT NULL,                 -- ECC / Pairing / Lattice / Hash-based / Symmetric / RSA / Isogeny
    primitive TEXT NOT NULL,              -- Signature / Hash / ZK-Proof / Commitment / KDF / Encryption / VRF / MPC-TSS
    curve_or_params TEXT,                 -- 如 'secp256k1', 'BLS12-381', 'BN254', 'Goldilocks', '256-bit'
    quantum_status TEXT NOT NULL,         -- vulnerable_shor / vulnerable_grover / quantum_safe / unknown
    ai_math_status TEXT NOT NULL DEFAULT 'unassessed' CHECK (
        ai_math_status IN ('parameter_sensitive', 'exploratory_watch', 'conservative_baseline', 'unassessed')),
    math_assumption TEXT,
    risk_tags TEXT,
    standard_ref TEXT                     -- 如 'SEC2', 'NIST FIPS 204', 'IETF RFC 8032'
);

-- 4. 加密库标准目录表
CREATE TABLE IF NOT EXISTS crypto_libs (
    lib_id TEXT NOT NULL PRIMARY KEY,              -- 标准 PURL，如 'pkg:cargo/k256', 'pkg:golang/github.com/consensys/gnark-crypto'
    name TEXT NOT NULL,
    pkg_ecosystem TEXT NOT NULL,          -- cargo / golang / npm / pypi / cpp / solidity
    repo_url TEXT,
    is_multi_algo INTEGER CHECK (is_multi_algo IN (0, 1)),      -- 1 表示聚合大库（如 openssl/ring/arkworks），需后续做 AST 下钻
    description TEXT
);

-- 5. 加密库 → 底层密码算法映射表（二次关联核心）
CREATE TABLE IF NOT EXISTS lib_algorithm_map (
    lib_id TEXT NOT NULL REFERENCES crypto_libs(lib_id),
    algo_id TEXT NOT NULL REFERENCES algorithms(algo_id),
    module_or_feature TEXT NOT NULL DEFAULT '',    -- 子模块或 Cargo feature，如 'ark-bls12-381'
    confidence TEXT NOT NULL,             -- high / medium / low
    evidence_url TEXT,
    notes TEXT,
    PRIMARY KEY (lib_id, algo_id, module_or_feature)
);

-- 6. 仓库 → 依赖库扫描结果表（代码解析证据轨）
CREATE TABLE IF NOT EXISTS repo_lib_deps (
    dep_id TEXT NOT NULL PRIMARY KEY,              -- hash(repo_id + package_purl + manifest_path + dep_type)
    repo_id TEXT NOT NULL REFERENCES repositories(repo_id),
    package_purl TEXT NOT NULL REFERENCES crypto_libs(lib_id),           -- 原始扫描到的 PURL，与 crypto_libs.lib_id 关联
    version TEXT,
    dep_type TEXT NOT NULL,               -- direct / transitive / submodule / vendored / unresolved
    is_dev_dep INTEGER CHECK (is_dev_dep IN (0, 1)),         -- 1 表示测试/开发依赖
    manifest_path TEXT,                   -- 如 'Cargo.lock', 'go.mod'
    scanned_commit_sha TEXT,
    scanned_at TEXT,
    scope TEXT CHECK (scope IN ('production', 'dev', 'test', 'docs', 'build')),  -- derived from manifest_path and is_dev_dep
    is_vendored INTEGER CHECK (is_vendored IN (0, 1))                            -- manifest sits in vendored or submodule code
);

-- 7. 项目官网/文档宣称算法表（文档证据轨，用于与代码扫描交叉验证）
CREATE TABLE IF NOT EXISTS project_algo_claims (
    claim_id TEXT NOT NULL PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(project_id),
    repo_id TEXT REFERENCES repositories(repo_id),
    algo_id TEXT NOT NULL REFERENCES algorithms(algo_id),
    usage_context TEXT NOT NULL,          -- consensus / tx_signature / zk_prover / state_hash / p2p_transport / wallet_key
    source_type TEXT NOT NULL,            -- official_docs / whitepaper / audit_report / manual_review
    evidence_url TEXT NOT NULL,
    confidence TEXT NOT NULL,             -- high / medium / low
    notes TEXT,
    verbatim_quote TEXT,
    intake_issue INTEGER                  -- GitHub Issue number of an intake-generated claim, else NULL
);

-- Controlled-vocabulary tags (hardware_wallet, mpc, ...) from project YAML `tags`.
CREATE TABLE project_tags (
    project_id TEXT NOT NULL REFERENCES projects(project_id),
    tag TEXT NOT NULL,
    PRIMARY KEY (project_id, tag)
);

-- Sourced links between institutions, e.g. Base operated_by Coinbase.
CREATE TABLE project_affiliations (
    project_id TEXT NOT NULL REFERENCES projects(project_id),
    related_project_id TEXT NOT NULL REFERENCES projects(project_id),
    relation TEXT NOT NULL CHECK (relation IN ('operated_by','built_by','spun_out_of','owned_by')),
    source_url TEXT NOT NULL,
    PRIMARY KEY (project_id, related_project_id, relation)
);
-- Public security records about a project (data/leads/security/*.yaml), one row per affected item.
-- Shown on the project page with their sources; not used in scoring.
CREATE TABLE security_leads (
    lead_id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(project_id),
    affected_kind TEXT NOT NULL CHECK (affected_kind IN ('library','algorithm','repository')),
    affected_id TEXT NOT NULL,
    summary TEXT NOT NULL,
    published TEXT NOT NULL,             -- ISO date
    reference_urls TEXT NOT NULL,        -- JSON array of https URLs
    intake_issue INTEGER                 -- GitHub Issue number of an intake-generated lead, else NULL
);

-- Each observed project/algorithm pair contributes once, across all recorded commits.
CREATE VIEW v_project_detected_algos AS
SELECT DISTINCT p.project_id, a.algo_id, a.family, a.quantum_status
FROM projects p
JOIN repositories r ON r.project_id = p.project_id
JOIN repo_lib_deps d ON d.repo_id = r.repo_id
JOIN crypto_libs l ON l.lib_id = d.package_purl
JOIN lib_algorithm_map m ON m.lib_id = l.lib_id
JOIN algorithms a ON a.algo_id = m.algo_id;

CREATE VIEW v_claim_vs_detected AS
WITH evidence AS (
    SELECT project_id, algo_id, 1 AS claimed, 0 AS detected FROM project_algo_claims
    UNION ALL
    SELECT project_id, algo_id, 0, 1 FROM v_project_detected_algos
)
SELECT project_id, algo_id, MAX(claimed) AS claimed, MAX(detected) AS detected,
       CASE WHEN MAX(claimed) = 1 AND MAX(detected) = 1 THEN 'both'
            WHEN MAX(claimed) = 1 THEN 'claimed_only' ELSE 'detected_only' END AS status
FROM evidence GROUP BY project_id, algo_id;

CREATE VIEW v_quantum_exposure AS
SELECT e.project_id, a.family, COUNT(*) AS algorithm_count,
       SUM(e.claimed) AS claimed_count, SUM(e.detected) AS detected_count,
       SUM(CASE WHEN a.quantum_status IN ('vulnerable_shor','vulnerable_grover')
                THEN e.detected ELSE 0 END) AS detected_vulnerable_count,
       SUM(CASE WHEN a.quantum_status IN ('vulnerable_shor','vulnerable_grover')
                THEN e.claimed ELSE 0 END) AS claimed_vulnerable_count
FROM v_claim_vs_detected e JOIN algorithms a ON a.algo_id = e.algo_id
GROUP BY e.project_id, a.family;

-- Scope and denominator of the latest full manifest scan, including zero-hit repos.
CREATE TABLE scan_snapshots (
    repo_id TEXT PRIMARY KEY REFERENCES repositories(repo_id),
    commit_sha TEXT,
    manifest_count INTEGER NOT NULL CHECK (manifest_count >= 0),
    tree_truncated INTEGER NOT NULL CHECK (tree_truncated IN (0, 1)),
    scan_status TEXT NOT NULL DEFAULT 'complete' CHECK (scan_status IN ('complete','partial','no_manifest','failed')),
    reason TEXT,
    parsed_manifest_count INTEGER NOT NULL DEFAULT 0 CHECK (parsed_manifest_count >= 0 AND parsed_manifest_count <= manifest_count),
    -- Manifests read only in part: dynamic setup.py values, unreadable -r includes or sibling manifests.
    skipped_manifest_count INTEGER NOT NULL DEFAULT 0 CHECK (skipped_manifest_count >= 0)
);

CREATE TABLE scan_candidates (
    repo_id TEXT NOT NULL REFERENCES scan_snapshots(repo_id),
    package_purl TEXT NOT NULL,
    PRIMARY KEY (repo_id, package_purl)
);

CREATE VIEW v_project_lib_coverage AS
SELECT r.project_id, c.package_purl,
       MAX(CASE WHEN d.dep_id IS NULL THEN 0 ELSE 1 END) AS recognized
FROM scan_candidates c JOIN repositories r ON r.repo_id = c.repo_id
JOIN scan_snapshots s ON s.repo_id = c.repo_id
LEFT JOIN repo_lib_deps d ON d.repo_id = c.repo_id AND d.package_purl = c.package_purl
                         AND d.scanned_commit_sha = s.commit_sha
GROUP BY r.project_id, c.package_purl;

-- Full project inventory. List-valued fields store JSON arrays in both engines.
CREATE TABLE project_catalog (
    canonical_id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    website_url TEXT NOT NULL,
    github_orgs TEXT NOT NULL,
    known_repos TEXT NOT NULL,
    tvl_usd DOUBLE PRECISION,
    sources TEXT NOT NULL,
    source_count INTEGER NOT NULL CHECK (source_count > 0),
    tier TEXT NOT NULL,
    in_formal_cbom INTEGER NOT NULL CHECK (in_formal_cbom IN (0, 1)),
    synced_at TEXT NOT NULL
);

CREATE TABLE repo_relations (
    source_repo_id TEXT NOT NULL REFERENCES repositories(repo_id),
    -- Local repository ID, or the canonical GitHub URL for an external parent.
    target_repo_id TEXT NOT NULL,
    relation_type TEXT NOT NULL CHECK (relation_type IN ('fork_of', 'depends_on', 'submodule_of')),
    evidence_url TEXT NOT NULL,
    PRIMARY KEY (source_repo_id, target_repo_id, relation_type, evidence_url)
);

-- Intermediate packages can be outside the curated crypto_libs inventory.
CREATE TABLE dep_chain_edges (
    repo_id TEXT NOT NULL REFERENCES repositories(repo_id),
    parent_purl TEXT NOT NULL,
    child_purl TEXT NOT NULL,
    manifest_path TEXT NOT NULL,
    scanned_commit_sha TEXT NOT NULL,
    PRIMARY KEY (repo_id, parent_purl, child_purl, manifest_path, scanned_commit_sha)
);
-- Benchmark ground truth: hand-reviewed primitives per project (data/bench/*.yaml).
-- present: 1 used in production, 0 reviewed as not used. status: candidate (drafted) or confirmed (human-reviewed).
CREATE TABLE bench_labels (
    project_id TEXT NOT NULL REFERENCES projects(project_id),
    algo_id TEXT NOT NULL REFERENCES algorithms(algo_id),
    present INTEGER NOT NULL CHECK (present IN (0, 1)),
    status TEXT NOT NULL CHECK (status IN ('candidate', 'confirmed')),
    usage TEXT NOT NULL,          -- JSON array
    surface TEXT,                 -- JSON array
    also_matches TEXT,            -- JSON array of algo_ids that also count as detection
    evidence TEXT NOT NULL,       -- JSON array of {kind, url, note}
    notes TEXT,
    PRIMARY KEY (project_id, algo_id)
);
-- Production view of the dependency track: drops test, docs, build and dev-only manifests.
CREATE VIEW v_project_detected_algos_prod AS
SELECT DISTINCT r.project_id, m.algo_id
FROM repo_lib_deps d
JOIN repositories r ON r.repo_id = d.repo_id
JOIN lib_algorithm_map m ON m.lib_id = d.package_purl
WHERE d.scope = 'production';
-- Code-layer findings (L3): path rules (T0), remote search (T1), local matching (T2), AST checks (T3).
CREATE TABLE code_findings (
    finding_id TEXT NOT NULL PRIMARY KEY,   -- sha256 of repo, commit, path, line, tier, rule and algorithm
    repo_id TEXT NOT NULL REFERENCES repositories(repo_id),
    commit_sha TEXT NOT NULL,
    path TEXT NOT NULL,
    line INTEGER,
    tier TEXT NOT NULL CHECK (tier IN ('T0', 'T1', 'T2', 'T3')),
    rule_id TEXT NOT NULL,
    algo_id TEXT NOT NULL REFERENCES algorithms(algo_id),
    scope TEXT NOT NULL CHECK (scope IN ('production', 'dev', 'test', 'docs', 'build')),
    is_vendored INTEGER NOT NULL CHECK (is_vendored IN (0, 1)),
    confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
    snippet TEXT,
    scanner_version TEXT NOT NULL
);
CREATE VIEW v_code_detected_algos AS
SELECT DISTINCT r.project_id, f.algo_id, f.tier, f.confidence
FROM code_findings f JOIN repositories r ON r.repo_id = f.repo_id
WHERE f.scope = 'production';
-- On-chain targets registered in project YAML (`onchain:`) and what scanning them found.
CREATE TABLE onchain_targets (
    target_id TEXT NOT NULL PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(project_id),
    chain TEXT NOT NULL,                 -- evm:<chain id> or solana:<cluster>
    address TEXT NOT NULL,
    role TEXT NOT NULL,
    source_url TEXT NOT NULL,            -- where the address is published
    notes TEXT
);
CREATE TABLE onchain_findings (
    finding_id TEXT NOT NULL PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(project_id),
    target_id TEXT NOT NULL REFERENCES onchain_targets(target_id),
    chain TEXT NOT NULL,
    address TEXT NOT NULL,               -- the target or the implementation behind its proxy
    address_role TEXT NOT NULL CHECK (address_role IN ('target', 'implementation')),
    block INTEGER NOT NULL,              -- block (EVM) or slot (Solana) the code was read at
    code_sha256 TEXT,
    method TEXT NOT NULL,                -- bytecode / verified_source / syscall / native_program / native_program_ref
    rule_id TEXT NOT NULL,
    algo_id TEXT NOT NULL REFERENCES algorithms(algo_id),
    detail TEXT NOT NULL,
    confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
    scanner_version TEXT NOT NULL
);
CREATE VIEW v_onchain_detected_algos AS
SELECT DISTINCT project_id, algo_id, method FROM onchain_findings;

-- One production project/primitive pair across the same evidence tracks as the explorer.
CREATE VIEW v_ai_math_exposure AS
WITH pairs AS (
    SELECT r.project_id, m.algo_id FROM repo_lib_deps d
    JOIN repositories r USING (repo_id) JOIN lib_algorithm_map m ON m.lib_id = d.package_purl
    WHERE d.scope = 'production' AND COALESCE(d.is_dev_dep, 0) = 0
    UNION
    SELECT project_id, algo_id FROM v_code_detected_algos WHERE tier IN ('T0', 'T3')
    UNION
    SELECT project_id, algo_id FROM v_onchain_detected_algos
)
SELECT p.project_id, a.algo_id, a.family, a.ai_math_status
FROM pairs p JOIN algorithms a USING (algo_id);
-- Which repositories had a code-layer scan at which commit, including scans with zero findings.
CREATE TABLE code_scan_coverage (
    repo_id TEXT NOT NULL REFERENCES repositories(repo_id),
    commit_sha TEXT NOT NULL,
    tiers TEXT NOT NULL,                 -- comma-separated, e.g. 'T0,T2'
    scanned_at TEXT NOT NULL,
    PRIMARY KEY (repo_id, commit_sha)
);
-- L4 (lightweight): whether the crate or Go package holding a confirmed finding is reachable
-- from an entry point through the workspace crate graph or the package import graph.
CREATE TABLE reach_findings (
    finding_id TEXT NOT NULL PRIMARY KEY,
    code_finding_id TEXT NOT NULL REFERENCES code_findings(finding_id),
    repo_id TEXT NOT NULL REFERENCES repositories(repo_id),
    commit_sha TEXT NOT NULL,
    method TEXT NOT NULL CHECK (method IN ('cargo-crate-graph', 'go-import-graph', 'solidity-entry-calls', 'js-entry-calls')),
    unit TEXT NOT NULL,                  -- crate or package directory
    reachable INTEGER CHECK (reachable IN (0, 1)),
    entry_kind TEXT NOT NULL CHECK (entry_kind IN ('binary', 'library', 'unknown')),
    entry_unit TEXT,                     -- one entry point that reaches the unit
    scanner_version TEXT NOT NULL
);
-- Confirmed source findings, minus those that L4 analysed and found unreachable.
CREATE VIEW v_code_reachable_algos AS
SELECT DISTINCT r.project_id, f.algo_id
FROM code_findings f JOIN repositories r ON r.repo_id = f.repo_id
WHERE f.tier = 'T3' AND f.scope = 'production'
  AND NOT EXISTS (SELECT 1 FROM reach_findings x WHERE x.code_finding_id = f.finding_id AND x.reachable = 0);
-- Failure-scenario scores (design section 6), written by build_db from cbom/score.py; site and MCP only read them.
CREATE TABLE project_scores (
    project_id TEXT NOT NULL PRIMARY KEY REFERENCES projects(project_id),
    scoring_version INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('scored', 'provisional', 'unconfirmed', 'unscored')),
    scope TEXT NOT NULL CHECK (scope IN ('full', 'sdk_only')),
    q REAL NOT NULL,                     -- risk points 0-100, one decimal
    s REAL NOT NULL,
    f REAL NOT NULL,
    c REAL NOT NULL,                     -- evidence coverage 0-100, higher is better
    r REAL NOT NULL,                     -- combine(Q, S, F) in risk points
    q_exposure REAL NOT NULL,            -- 100 x D_Q: share of critical function a quantum computer breaks
    q_surface INTEGER NOT NULL,          -- screened (algorithm, position) pairs that would need to migrate
    grade TEXT CHECK (grade IN ('A', 'B', 'C', 'D', 'E')),   -- NULL unless status = 'scored'
    confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
    readiness INTEGER NOT NULL CHECK (readiness IN (0, 1)),   -- PQ and Shor-breakable algorithms share a function
    corrob REAL NOT NULL,
    anchor INTEGER NOT NULL CHECK (anchor IN (0, 1))
);
-- Events behind each dimension (Q, S, F) and coverage gaps (C), ranked by contribution within a dimension.
CREATE TABLE score_factors (
    project_id TEXT NOT NULL REFERENCES projects(project_id),
    dimension TEXT NOT NULL CHECK (dimension IN ('Q', 'S', 'F', 'C')),
    rank INTEGER NOT NULL,
    code TEXT NOT NULL,                  -- explanation code, e.g. s.single_lib, f.cause_pairing, c.no_code_scan
    event_id TEXT NOT NULL,              -- quantum, a lib_id, legacy:/cause:/math:/setup:/nonce: ids, pq: rows, gap code
    algo_id TEXT,                        -- set when the event involves exactly one algorithm
    lib_id TEXT,
    algos TEXT NOT NULL,                 -- JSON array of algo_ids, largest damage first
    probability REAL,                    -- lambda x D or E_h; 0 for informational rows, NULL for coverage gaps
    contribution REAL NOT NULL,          -- risk points R loses without the event; coverage points for C rows
    functions TEXT NOT NULL,             -- JSON array of at most 3 {class, zone, damage}
    PRIMARY KEY (project_id, dimension, rank)
);
-- Plain-language explanation sentences with [[term:]], [[algo:]], [[lib:]] and [[repo:]] markup.
CREATE TABLE project_explanations (
    project_id TEXT NOT NULL REFERENCES projects(project_id),
    lang TEXT NOT NULL CHECK (lang IN ('zh', 'en')),
    section TEXT NOT NULL CHECK (section IN ('grade', 'stuck', 'affected', 'fragile', 'certainty')),
    position INTEGER NOT NULL,
    text TEXT NOT NULL,
    refs TEXT NOT NULL,                  -- JSON array of 'kind:id' references in the text
    PRIMARY KEY (project_id, lang, section, position)
);
-- Build metadata: schema_version, scoring_version, generated_at; grade_cuts, grade_anchors and scoring_constants (JSON).
CREATE TABLE meta (
    key TEXT NOT NULL PRIMARY KEY,
    value TEXT NOT NULL
);
