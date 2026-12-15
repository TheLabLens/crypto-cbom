"""Failure-scenario scoring (design section 6) on small in-memory catalogues; cases follow design section 13."""
import builtins
import json
import shutil
import sqlite3
from pathlib import Path

import pytest
import yaml

import manifest_harness  # noqa: F401  (puts pipelines/ on sys.path)
import validate
from cbom import score
from score_harness import CONFIG, ROOT, Catalogue, config

PQ_LIB = "pkg:cargo/ml-dsa"
HYBRID = "pkg:cargo/near-crypto"


def run(cat, cfg=None):
    return score.score_all(cat.db, cfg or CONFIG)


def result(rows, pid="p"):
    row = dict(zip(score.SCORE_COLUMNS, next(r for r in rows.scores if r[0] == pid)))
    row["factors"] = [dict(zip(score.FACTOR_COLUMNS, f)) for f in rows.factors if f[0] == pid]
    return row


def one(cat, pid="p", cfg=None):
    return result(run(cat, cfg), pid)


def events(r, dim=None):
    return [f for f in r["factors"] if f["dimension"] != "C" and not f["event_id"].startswith("pq:")
            and (dim is None or f["dimension"] == dim)]


def ids(r, dim=None):
    return [f["event_id"] for f in events(r, dim)]


def node(cat, pid="p", purpose="node_client", **kw):
    cat.project(pid)
    return cat.repo(pid, "node", purpose, **kw)


def dims(r):
    return r["q"], r["s"], r["f"]


# ---------- 1. evidence rules ----------

def test_t2_findings_are_ignored():
    cat = Catalogue()
    cat.finding(node(cat), "ecdsa-secp256k1", tier="T2")
    assert one(cat)["status"] == "unscored"


@pytest.mark.parametrize("reachable, status", [(0, "unscored"), (1, "scored"), ("unknown", "scored")])
def test_unreachable_t3_findings_are_ignored(reachable, status):
    cat = Catalogue()
    cat.finding(node(cat), "ecdsa-secp256k1", reachable=reachable)
    assert one(cat)["status"] == status


@pytest.mark.parametrize("kw", [dict(vendored=1), dict(tier="T0"), dict(tier="T1")])
def test_vendored_path_and_search_findings_are_weak(kw):
    cat = Catalogue()
    cat.finding(node(cat), "ecdsa-secp256k1", **kw)
    r = one(cat)
    assert r["status"] == "unconfirmed" and r["grade"] is None and r["r"] == 0


def test_test_scope_findings_and_dev_dependencies_are_ignored():
    cat = Catalogue()
    rid = node(cat)
    cat.finding(rid, "ecdsa-secp256k1", scope="test")
    cat.dep(rid, cat.lib("pkg:cargo/k256", ["ecdsa-secp256k1"]), scope="dev")
    cat.dep(rid, cat.lib("pkg:cargo/ed", ["ed25519"]), dev=1)
    assert one(cat)["status"] == "unscored"


def test_claim_position_follows_its_repository():
    cat = Catalogue()
    cat.project("p")
    sdk = cat.repo("p", "sdk", "sdk")
    cat.claim("p", "ecdsa-secp256k1", sdk)
    r = one(cat)
    assert r["q"] == 16.2                                   # 0.3 x 0.9 x 1.0 x 0.6
    assert json.loads(events(r, "Q")[0]["functions"])[0]["zone"] == "sdk"
    cat.project("q")
    cat.claim("q", "ecdsa-secp256k1")
    r = one(cat, "q")
    assert r["q"] == 27.0 and json.loads(events(r, "Q")[0]["functions"])[0]["zone"] == "protocol"


def test_planned_claims_are_ignored():
    cat = Catalogue()
    cat.project("p")
    cat.claim("p", "ml-dsa-65", usage="planned_signature")
    assert one(cat)["status"] == "unscored"


def test_polyfill_packages_count_as_transitive():
    cat = Catalogue()
    cat.dep(node(cat), cat.lib("pkg:npm/browserify-sign", ["ecdsa-secp256k1"]))
    assert one(cat)["status"] == "unconfirmed"


@pytest.mark.parametrize("rule, single", [("api.secp256k1.sign", True), ("const.secp256k1.order", False)])
def test_const_rules_mark_the_projects_own_implementation(rule, single):
    cat = Catalogue()
    rid = node(cat)
    cat.dep(rid, cat.lib("pkg:cargo/k256", ["ecdsa-secp256k1"]))
    cat.finding(rid, "ecdsa-secp256k1", rule=rule)
    assert ("pkg:cargo/k256" in ids(one(cat), "S")) is single


# ---------- 2. multi-algorithm libraries and providers ----------

@pytest.mark.parametrize("multi, algos", [(1, ["ecdsa-secp256k1"]), (0, ["ecdsa-secp256k1", "ed25519"])])
def test_multi_algorithm_library_without_corroboration_is_no_single_point(multi, algos):
    cat = Catalogue()
    cat.dep(node(cat), cat.lib("pkg:cargo/big", algos, multi=multi))
    r = one(cat)
    assert r["status"] == "unconfirmed" and not events(r, "S")


def test_multi_algorithm_library_corroborated_by_source_is_a_provider():
    cat = Catalogue()
    rid = node(cat)
    cat.dep(rid, cat.lib("pkg:cargo/big", ["ecdsa-secp256k1", "ed25519"], multi=1))
    cat.finding(rid, "ecdsa-secp256k1")
    s = events(one(cat), "S")
    assert [f["event_id"] for f in s] == ["pkg:cargo/big"] and json.loads(s[0]["algos"]) == ["ecdsa-secp256k1"]


def test_protocol_claim_corroborates_but_a_claim_on_another_repo_does_not():
    cat = Catalogue()
    rid = node(cat)
    cat.dep(rid, cat.lib("pkg:cargo/big", ["ecdsa-secp256k1", "ed25519"], multi=1))
    cat.claim("p", "ecdsa-secp256k1")
    assert ids(one(cat), "S") == ["pkg:cargo/big"]
    other = Catalogue()
    rid = node(other)
    sdk = other.repo("p", "sdk", "sdk")
    other.dep(rid, other.lib("pkg:cargo/big", ["ecdsa-secp256k1", "ed25519"], multi=1))
    other.claim("p", "ecdsa-secp256k1", sdk)
    assert ids(one(other), "S") == []


def test_standard_library_source_in_another_repo_is_a_second_provider():
    cat = Catalogue()
    rid = node(cat)
    cat.dep(rid, cat.lib("pkg:cargo/k256", ["ecdsa-secp256k1"]))
    assert ids(one(cat), "S") == ["pkg:cargo/k256"]
    cat.finding(cat.repo("p", "wallet", "wallet"), "ecdsa-secp256k1")    # src:<wallet repo>
    assert ids(one(cat), "S") == []


# ---------- 3. screening ----------

def test_low_damage_exposures_are_screened():
    cat = Catalogue()
    cat.finding(node(cat, purpose="sdk"), "sha-256")                   # 1.0 x 0.3 x 0.6 = 0.18
    assert one(cat)["status"] == "unconfirmed"


def test_screening_boundary_compares_rounded_values():
    cat = Catalogue()
    cat.finding(node(cat), "sha-1")                                    # 1.0 x 0.3 x 1.0 = 0.3 passes
    r = one(cat)
    assert r["status"] == "scored" and ids(r, "F") == ["legacy:sha-1"]
    claim_only = Catalogue()
    claim_only.claim(node(claim_only).split("/")[0], "sha-1", "p/acme/node")   # 0.9 x 0.3 x 1.0 = 0.27
    assert one(claim_only)["status"] == "unconfirmed"


# ---------- 4. quantum common cause ----------

def test_quantum_damage_takes_the_maximum_inside_one_function():
    cat = Catalogue()
    rid = node(cat)
    for algo in ("ecdsa-secp256k1", "ed25519", "ecdsa-p256", "rsa", "bip340"):
        cat.finding(rid, algo)
    r = one(cat)
    assert (r["q"], r["q_exposure"], r["q_surface"]) == (30.0, 100.0, 5)


def test_quantum_damage_combines_functions_by_noisy_or():
    cat = Catalogue()
    rid = node(cat, purpose="sdk")
    cat.finding(rid, "ecdsa-secp256k1")                                # sign/sdk 0.6
    cat.finding(rid, "x25519")                                         # key_exchange/sdk 0.48
    r = one(cat)
    assert r["q_exposure"] == 79.2 and r["q"] == 23.8                  # 1 - 0.4 x 0.52 = 0.792


# ---------- 5. post-quantum algorithms ----------

def test_pq_algorithm_in_the_same_function_halves_its_quantum_damage():
    cat = Catalogue()
    rid = node(cat)
    cat.finding(rid, "ecdsa-secp256k1")
    cat.finding(rid, "ml-dsa-65")
    r = one(cat)
    assert (r["q"], r["readiness"]) == (15.0, 1)
    assert ids(r, "F") == [] and [f["event_id"] for f in r["factors"] if f["code"] == "f.pq_watch"] == ["pq:ml-dsa-65"]


def test_pq_algorithm_in_another_position_does_not_change_q():
    cat = Catalogue()
    cat.finding(node(cat), "ecdsa-secp256k1")
    cat.finding(cat.repo("p", "sdk", "sdk"), "ml-dsa-65")
    r = one(cat)
    assert (r["q"], r["readiness"]) == (30.0, 0)


def test_sole_pq_library_is_informational_only():
    cat = Catalogue()
    rid = node(cat)
    cat.finding(rid, "ecdsa-secp256k1")
    cat.dep(rid, cat.lib(PQ_LIB, ["ml-dsa-65"]))
    r = one(cat)
    info = [f for f in r["factors"] if f["code"] == "s.pq_single_lib"]
    assert r["s"] == 0 and not events(r, "S")
    assert [(f["event_id"], f["probability"], f["contribution"]) for f in info] == [(f"pq:{PQ_LIB}:ml-dsa-65", 0, 0)]


def base_project(cat, pid="p"):
    """Node repo: ECDSA from one external library, SHA-1 and BN254 by source; an SDK with X25519."""
    rid = node(cat, pid)
    cat.dep(rid, cat.lib("pkg:cargo/k256", ["ecdsa-secp256k1"]))
    cat.finding(rid, "sha-1")
    cat.finding(rid, "bn254-pairing")
    cat.finding(cat.repo(pid, "sdk", "sdk"), "x25519")
    return rid


def test_adding_pq_only_evidence_never_raises_a_dimension():
    cat = Catalogue()
    base_project(cat)
    before = dims(one(cat))
    cat.dep(cat.repo("p", "wallet", "wallet"), cat.lib(PQ_LIB, ["ml-dsa-65"]))    # new position
    cat.finding("p/acme/sdk", "ml-kem")
    after = dims(one(cat))
    assert all(a <= b for a, b in zip(after, before))
    cat.dep("p/acme/node", PQ_LIB)                                                   # same repository
    same = dims(one(cat))
    assert all(a <= b for a, b in zip(same, after)) and same[0] < after[0]


def test_replacing_every_use_of_a_classical_algorithm_never_raises_a_dimension():
    old, new = Catalogue(), Catalogue()
    rid = base_project(old)
    old.finding(rid, "ed25519")
    rid = node(new)
    new.dep(rid, new.lib(PQ_LIB, ["ml-dsa-65"]))                       # ECDSA replaced by ML-DSA
    new.finding(rid, "sha-1")
    new.finding(rid, "bn254-pairing")
    new.finding(rid, "ml-dsa-65")                                      # ed25519 replaced too
    new.finding(new.repo("p", "sdk", "sdk"), "x25519")
    a, b = one(old), one(new)
    assert all(x <= y for x, y in zip(dims(b), dims(a)))
    assert not any("ml-dsa" in f["event_id"] for f in events(b))
    assert any(f["code"] == "f.pq_watch" for f in b["factors"])


def test_replacing_part_of_the_uses_can_raise_s():
    cat = Catalogue()
    rid = node(cat)
    sdk = cat.repo("p", "sdk", "sdk")
    cat.dep(rid, cat.lib("pkg:cargo/k256", ["ecdsa-secp256k1"]))
    cat.dep(sdk, cat.lib("pkg:npm/elliptic-lite", ["ecdsa-secp256k1"]))
    assert one(cat)["s"] == 0
    after = Catalogue()
    rid = node(after)
    sdk = after.repo("p", "sdk", "sdk")
    after.dep(rid, after.lib("pkg:cargo/k256", ["ecdsa-secp256k1"]))
    after.dep(sdk, after.lib(PQ_LIB, ["ml-dsa-65"]))                    # the SDK moved to ML-DSA
    r = one(after)
    assert r["s"] > 0 and ids(r, "S") == ["pkg:cargo/k256"]           # expected (design section 6.5)


def test_hybrid_library_takes_over_a_standard_library_provider():
    cat = Catalogue()
    rid = node(cat)
    cat.finding(rid, "ed25519")                                        # src:<repo>
    assert one(cat)["s"] == 0
    cat.dep(rid, cat.lib(HYBRID, ["ml-dsa-65", "ed25519"], multi=1))
    r = one(cat)
    assert ids(r, "S") == [HYBRID] and r["s"] > 0                       # expected (design section 6.5)


def test_hybrid_library_adds_an_exposure_behind_a_protocol_claim():
    cat = Catalogue()
    cat.project("p")
    cat.claim("p", "ed25519")
    assert one(cat)["q_surface"] == 1
    cat.dep(cat.repo("p", "wallet", "wallet"), cat.lib(HYBRID, ["ml-dsa-65", "ed25519"], multi=1))
    assert one(cat)["q_surface"] == 2                                   # (ed25519, wallet) is new


def test_pq_only_library_in_the_same_repository_changes_no_provider():
    cat = Catalogue()
    rid = node(cat)
    cat.finding(rid, "ed25519")
    before = one(cat)
    cat.dep(rid, cat.lib(PQ_LIB, ["ml-dsa-65"]))
    after = one(cat)
    assert (after["s"], after["f"]) == (before["s"], before["f"]) and after["q"] <= before["q"]


def test_pq_set_is_derived_from_the_catalogue():
    cat = Catalogue()
    rid = node(cat)
    cat.finding(rid, "tfhe")
    cat.finding(rid, "ml-dsa-65")
    assert score._Catalogue(cat.db, CONFIG).pq == {"ml-dsa-65", "ml-kem"}
    assert ids(one(cat), "F") == ["cause:lattice_ml"]                    # tfhe is quantum_safe but not a PQ target


# ---------- 6-8. combination, grades, contributions ----------

def mixed():
    cat = Catalogue()
    base_project(cat, "p")
    rid = node(cat, "zk")
    cat.finding(rid, "groth16")
    cat.finding(rid, "bls12-381-signature")
    cat.dep(rid, cat.lib("pkg:cargo/blst", ["bls12-381-signature"]))
    cat.finding(rid, "frost")
    cat.project("wallet", "Wallet")
    w = cat.repo("wallet", "app", "wallet")
    cat.dep(w, "pkg:cargo/k256")
    cat.finding(w, "poseidon")
    cat.finding(w, "pedersen-hash")
    cat.project("sdk", "CEX")
    cat.claim("sdk", "ed25519", cat.repo("sdk", "client", "sdk"))
    cat.project("chain")
    cat.onchain("chain", "ecdsa-secp256k1")
    cat.project("empty")
    return cat


def test_r_is_never_below_a_dimension():
    for row in run(mixed()).scores:
        r = dict(zip(score.SCORE_COLUMNS, row))
        assert r["r"] >= max(r["q"], r["s"], r["f"])


def test_reference_profiles_and_cuts_follow_the_constants():
    points, cuts = score.grade_table(CONFIG)
    assert points == {"A": 0.0, "B": 30.0, "C": 41.2, "D": 50.6, "E": 65.1}
    assert cuts == {"A": 150, "B": 356, "C": 459, "D": 579}
    moved_points, moved = score.grade_table(config(lambda_quantum=0.2))
    assert moved_points["B"] == 20.0 and all(moved[g] != cuts[g] for g in cuts)
    assert run(Catalogue()).meta["grade_cuts"] == {"A": 15.0, "B": 35.6, "C": 45.9, "D": 57.9}


@pytest.mark.parametrize("r, grade", [(14.9, "A"), (15.0, "B"), (35.5, "B"), (35.6, "C"), (45.8, "C"), (45.9, "D"),
                                      (57.9, "E"), (100.0, "E")])
def test_grade_boundaries_compare_integer_tenths(r, grade):
    assert score.grade_of(r, score.grade_table(CONFIG)[1]) == grade


def test_contributions_are_leave_one_out_and_rows_are_ranked():
    r = one(mixed())
    q, s, f, total = r["q"] / 100, r["s"] / 100, r["f"] / 100, r["r"] / 100
    rows = {x["event_id"]: x for x in events(r)}
    assert rows["quantum"]["contribution"] == pytest.approx(100 * (total - score.combine([s, f])), abs=0.06)
    assert rows["pkg:cargo/k256"]["contribution"] == pytest.approx(100 * (total - score.combine([q, f])), abs=0.06)
    for dim in "QSF":
        values = [(-x["contribution"], x["event_id"]) for x in events(r, dim)]
        assert values == sorted(values) and [x["rank"] for x in events(r, dim)] == list(range(1, len(values) + 1))
    assert ids(r, "F") == ["legacy:sha-1", "cause:pairing_nfs"]


def test_equal_contributions_are_ordered_by_event_id_and_info_rows_come_last():
    cat = Catalogue()
    rid = node(cat)
    cat.dep(rid, cat.lib("pkg:cargo/zz", ["ecdsa-secp256k1"]))
    cat.dep(rid, cat.lib("pkg:cargo/aa", ["ed25519"]))
    cat.dep(rid, cat.lib(PQ_LIB, ["ml-dsa-65"]))
    s = [f for f in one(cat)["factors"] if f["dimension"] == "S"]
    assert [f["event_id"] for f in s] == ["pkg:cargo/aa", "pkg:cargo/zz", f"pq:{PQ_LIB}:ml-dsa-65"]
    assert [f["rank"] for f in s] == [1, 2, 3]


# ---------- 9-10. coverage, confidence, scope, empty cases ----------

@pytest.mark.parametrize("kw, c", [(dict(), 100.0), (dict(code=False), 65.2), (dict(status="partial"), 93.5),
                                   (dict(skipped=2), 93.5), (dict(status="no_manifest"), 93.5),
                                   (dict(status=None, code=False), 0.0)])
def test_coverage_of_one_repository(kw, c):
    cat = Catalogue()
    cat.claim(node(cat, **kw).split("/")[0], "ecdsa-secp256k1")
    assert one(cat)["c"] == c


def test_coverage_is_weighted_by_position_and_counts_inactive_repositories():
    cat = Catalogue()
    cat.claim(node(cat).split("/")[0], "ecdsa-secp256k1")
    cat.repo("p", "client", "sdk", status=None, code=False)
    assert one(cat)["c"] == 62.5                                       # 1.0 / (1.0 + 0.6)
    other = Catalogue()
    other.claim(node(other).split("/")[0], "ecdsa-secp256k1")
    other.repo("p", "gone", "node_client", active=0, status="failed", code=False)
    r = one(other)
    assert r["c"] == 50.0 and [f["code"] for f in r["factors"] if f["dimension"] == "C"][0] == "c.inactive_repos"


def test_closed_source_node_repositories_are_flagged_even_when_inactive():
    cat = Catalogue()
    cat.claim(node(cat).split("/")[0], "ecdsa-secp256k1")
    cat.repo("p", "closed", "node_client", active=0, lang="Dockerfile", status="failed", code=False)
    gaps = [f["code"] for f in one(cat)["factors"] if f["dimension"] == "C"]
    assert "c.inactive_repos" in gaps and "c.closed_source_component" in gaps


def test_projects_without_repositories():
    cat = Catalogue()
    cat.project("p")
    cat.claim("p", "ecdsa-secp256k1")
    cat.project("q")
    r, q = one(cat), one(cat, "q")
    assert (r["c"], r["status"], r["scope"]) == (50.0, "scored", "full")
    assert (q["c"], q["corrob"], q["status"], q["grade"]) == (0.0, 0.0, "unscored", None)


def test_confidence_table():
    cat = Catalogue()
    rid = node(cat)
    cat.finding(rid, "ecdsa-secp256k1")
    r = one(cat)
    assert (r["confidence"], r["corrob"], r["anchor"]) == ("medium", 0.0, 0)  # one evidence class, no anchor
    cat.dep(rid, cat.lib("pkg:cargo/k256", ["ecdsa-secp256k1"]))
    assert (one(cat)["confidence"], one(cat)["corrob"]) == ("high", 1.0)      # source + dependency
    low = Catalogue()
    low.claim(node(low, status=None, code=False).split("/")[0], "ecdsa-secp256k1", "p/acme/node")
    r = one(low)
    assert (r["confidence"], r["status"], r["grade"]) == ("low", "provisional", None) and r["r"] > 0


def test_sdk_only_scope():
    cat = Catalogue()
    cat.project("p")
    cat.claim("p", "ecdsa-secp256k1", cat.repo("p", "client", "sdk"))
    cat.repo("p", "api", "service")
    assert one(cat)["scope"] == "sdk_only"
    cat.onchain("p", "ecdsa-secp256k1")
    assert one(cat)["scope"] == "full"
    other = Catalogue()
    other.project("p")
    other.claim("p", "ecdsa-secp256k1", other.repo("p", "client", "sdk"))
    other.repo("p", "node", "node_client")
    assert one(other)["scope"] == "full"


# ---------- 11. determinism ----------

def test_same_input_gives_identical_rows():
    first, second = run(mixed()), run(mixed())
    assert (first.scores, first.factors, first.explanations) == (second.scores, second.factors, second.explanations)
    cat = mixed()
    assert repr(run(cat)) == repr(run(cat))


# ---------- 12. common causes ----------

def test_one_cause_event_uses_the_nested_formula():
    cat = Catalogue()
    rid = node(cat)
    cat.finding(rid, "bls12-381-signature")                            # fr 0.10, sign/node d 1.0
    cat.finding(cat.repo("p", "contracts", "contracts"), "bn254-pairing")   # fr 0.15, other/contracts d 0.3
    f = events(one(cat), "F")
    assert [x["event_id"] for x in f] == ["cause:pairing_nfs"]
    e = f[0]["probability"]
    assert e == pytest.approx(0.05 * 0.3 + 0.10 * (1 - 0.7 * 0.0), abs=1e-3)   # 0.115
    assert max(0.10 * 1.0, 0.15 * 0.3) <= e <= 0.10 * 1.0 + 0.15 * 0.3


def test_an_algorithm_belongs_to_one_event_per_cause():
    cat = Catalogue()
    cat.finding(node(cat), "groth16")
    assert sorted(ids(one(cat), "F")) == ["cause:pairing_nfs", "setup:groth16"]


def test_untagged_math_rule_is_its_own_event():
    cat = Catalogue()
    cat.finding(node(cat), "pedersen-hash")
    r = one(cat)
    assert ids(r, "F") == ["math:pedersen-hash"] and events(r, "F")[0]["code"] == "f.exploratory_watch"


# ---------- 13. configuration checks ----------

@pytest.mark.parametrize("change, key_path", [
    (lambda c: c["fragility_causes"].update(made_up={"zh": "x", "en": "x"}), ("fragility_causes", "made_up")),
    (lambda c: c["pq_set"]["primitives"].append("Teleport"), ("pq_set", "primitives", 3)),
    (lambda c: c["role_weight"].pop("KDF"), ("role_weight",)),
    (lambda c: c["function_class"].pop("Commitment"), ("function_class",)),
    (lambda c: c["grade_issues"].update(C=0), ("grade_issues",)),
])
def test_check_config_reports_one_problem(change, key_path):
    cfg = config()
    change(cfg)
    problems = score.check_config(cfg, Catalogue().db)
    assert [p[0] for p in problems] == [key_path]


def test_check_config_accepts_the_shipped_configuration_without_reading_files(monkeypatch):
    db = Catalogue().db

    def forbidden(*args, **kwargs):
        raise AssertionError("check_config must not read files")

    monkeypatch.setattr(builtins, "open", forbidden)
    monkeypatch.setattr(Path, "read_text", forbidden)
    assert score.check_config(config(), db) == []


@pytest.fixture
def data(tmp_path):
    root = tmp_path / "data"
    (root / "kb").mkdir(parents=True)
    shutil.copy(ROOT / "data" / "algorithms.yaml", root / "algorithms.yaml")
    for name in ("explain.yaml", "glossary.yaml"):
        shutil.copy(ROOT / "data" / "kb" / name, root / "kb" / name)
    return root


def compile_error(data, text):
    (data / "kb" / "scoring.yaml").write_text(text)
    with pytest.raises(ValueError) as exc:
        validate.compile_catalogue(sqlite3.connect(":memory:"), data)
    return str(exc.value)


def line_of(text, needle):
    return next(i for i, line in enumerate(text.splitlines(), 1) if needle in line)


def test_compile_catalogue_returns_the_checked_configuration(data):
    shutil.copy(ROOT / "data" / "kb" / "scoring.yaml", data / "kb" / "scoring.yaml")
    cfg = validate.compile_catalogue(sqlite3.connect(":memory:"), data)
    assert cfg["scoring_version"] == CONFIG["scoring_version"] and "codes" in cfg["explain"]


def test_compile_catalogue_reports_schema_errors_with_their_line(data):
    text = (ROOT / "data" / "kb" / "scoring.yaml").read_text().replace("lambda_quantum: 0.30", "lambda_quantum: 2")
    error = compile_error(data, text)
    assert f"kb/scoring.yaml:{line_of(text, 'lambda_quantum: 2')}: lambda_quantum: " in error


def test_compile_catalogue_reports_unknown_cause_tags_with_their_line(data):
    text = (ROOT / "data" / "kb" / "scoring.yaml").read_text().replace("  lattice_ml:\n", "  lattice_mlx:\n")
    error = compile_error(data, text)
    # Marks point at the value node, as in every validate error: here the first line of the nested mapping.
    assert f"kb/scoring.yaml:{line_of(text, 'lattice_mlx:') + 1}: fragility_causes.lattice_mlx: " in error


def test_compile_catalogue_reports_cause_tags_without_an_explanation_template(data):
    text = (ROOT / "data" / "kb" / "scoring.yaml").read_text()
    (data / "kb" / "scoring.yaml").write_text(text)
    explain_path = data / "kb" / "explain.yaml"
    templates = yaml.safe_load(explain_path.read_text())
    del templates["codes"]["f.cause_lattice"]
    explain_path.write_text(yaml.safe_dump(templates, allow_unicode=True))
    with pytest.raises(ValueError) as exc:
        validate.compile_catalogue(sqlite3.connect(":memory:"), data)
    assert (f"kb/scoring.yaml:{line_of(text, '  lattice_ml:') + 1}: fragility_causes.lattice_ml: "
            "kb/explain.yaml has no template for code 'f.cause_lattice'") in str(exc.value)


@pytest.mark.parametrize("name", ["explain.yaml", "glossary.yaml"])
def test_compile_catalogue_requires_the_explanation_files(data, name):
    shutil.copy(ROOT / "data" / "kb" / "scoring.yaml", data / "kb" / "scoring.yaml")
    (data / "kb" / name).unlink()
    with pytest.raises(ValueError, match=f"kb/{name}: missing"):
        validate.compile_catalogue(sqlite3.connect(":memory:"), data)


def test_shipped_configuration_matches_its_schema():
    validate.Draft202012Validator(json.loads((ROOT / "schema" / "scoring.schema.json").read_text())).validate(
        yaml.safe_load((ROOT / "data" / "kb" / "scoring.yaml").read_text()))
