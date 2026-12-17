"""Run at the warehouse repo root. Redirect stdout to web/src/pages/aave.json."""
import csv
import json
import re
import sqlite3
from pathlib import Path


def read_csv(path):
    with open(path, newline="", encoding="utf-8") as stream:
        return list(csv.DictReader(stream))


def export():
    runs = [json.loads(Path(f"warehouse/runs/step{step}.json").read_text())
            for step in ("2", "3a", "3b")]
    registration, trace, current = runs
    for run in runs:
        if run["status"] != "complete" or run["network"] != "eip155:1":
            raise ValueError("Expected completed Ethereum snapshots")
    if current["upstream_run_ids"] != [registration["run_id"], trace["run_id"]]:
        raise ValueError("Mismatched upstream runs")
    files = current["artifacts"]
    db = sqlite3.connect("file:warehouse/atlas.sqlite?mode=ro", uri=True)
    db.execute("BEGIN")
    symbols = {r["underlying"]: r["symbol"] for r in read_csv(registration["artifacts"]["assets"])}
    core = {}
    for row in read_csv(files["markets_assets_csv"]):
        if row["listing_block_hash"] != current["block_hash"]:
            raise ValueError("Stale attribution file")
        detail = core.setdefault(row["underlying"], {})
        if row["status"] == "verified":
            detail[row["channel"]] = row["related_party"]
            if row["channel"] == "asset":
                detail["role"] = row["role"]
    markets = {}
    for row in read_csv(files["markets_deployments_csv"]):
        if row["block_hash"] != current["block_hash"]:
            raise ValueError("Stale deployment file")
        market = markets.setdefault(row["market"], dict(
            name=row["market"].split(":")[-1], source=row["registry_source"],
            count=int(row["reserve_count"]), contracts=[], assets=[]))
        market["contracts"].append({k: row[k] for k in ("role", "address", "implementation")})
    for key, market in markets.items():
        file = Path(files["fixed_registry"]) / "src" / market["source"].split("/")[-1]
        for name, address in re.findall(r'constant\s+(\w+)_UNDERLYING\s*=\s*(0x\w{40})', file.read_text()):
            symbols.setdefault(address.lower(), name)
        pairs = db.execute("""
            SELECT a.address, p.address FROM published_edges l
            JOIN published_edges o ON o.run_id=l.run_id AND o.subject_id=l.subject_id
                AND o.asset_id=l.object_id AND o.relation='uses_oracle'
            JOIN nodes a ON a.node_id=l.object_id JOIN nodes p ON p.node_id=o.object_id
            WHERE l.run_id=? AND l.subject_id=? AND l.relation='lists_asset'
            ORDER BY a.address
        """, (current["run_id"], key)).fetchall()
        if len(pairs) != market["count"] or len(set(a for a, _ in pairs)) != len(pairs):
            raise ValueError(f"Incomplete reserve data for {key}")
        for address, oracle in pairs:
            info = core[address] if market["name"] == "core" else {}
            market["assets"].append(dict(address=address, symbol=symbols.get(address, address[:10]),
                                         oracle=oracle, **info))
    return dict(blocks=[r["block_number"] for r in runs], markets=list(markets.values()))


if __name__ == "__main__":
    print(json.dumps(export(), indent=2))
