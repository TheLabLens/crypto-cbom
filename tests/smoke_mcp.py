"""AC-10 smoke test: start `cbom mcp` and `python -m cbom mcp` as a client would and fetch one report.

    python tests/smoke_mcp.py --db dist/crypto_cbom.sqlite --project ethereum

Each launcher gets initialize, notifications/initialized, tools/list and tools/call
get_project_report within a 5 second budget; the result must carry scores.grade, scores.scope,
the four dimensions and an explanation. Exit status 0 on success, 1 otherwise.
"""
import argparse
import json
import queue
import shutil
import subprocess
import sys
import threading
import time

TIMEOUT = 5.0
TOOLS = {"search", "get_project_report", "get_project_scores", "get_primitive_risk", "get_library", "list_projects"}


class Failure(Exception):
    pass


class Session:
    def __init__(self, command):
        self.proc = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        self.lines = queue.Queue()
        threading.Thread(target=self._read, daemon=True).start()
        self.deadline = time.monotonic() + TIMEOUT
        self.next_id = 0

    def _read(self):
        for line in iter(self.proc.stdout.readline, b""):
            self.lines.put(line)

    def send(self, method, params=None, notify=False):
        msg = dict(jsonrpc="2.0", method=method)
        if params is not None:
            msg["params"] = params
        if not notify:
            self.next_id += 1
            msg["id"] = self.next_id
        self.proc.stdin.write(json.dumps(msg).encode() + b"\n")
        self.proc.stdin.flush()
        if notify:
            return None
        try:
            reply = json.loads(self.lines.get(timeout=max(0.0, self.deadline - time.monotonic())))
        except queue.Empty:
            raise Failure(f"no reply to {method} within {TIMEOUT:.0f} s") from None
        if reply.get("id") != msg["id"]:
            raise Failure(f"{method}: reply id {reply.get('id')!r}, expected {msg['id']}")
        if "error" in reply:
            raise Failure(f"{method}: error {reply['error']}")
        return reply["result"]

    def close(self):
        self.proc.stdin.close()
        try:
            code = self.proc.wait(timeout=max(0.5, self.deadline - time.monotonic()))
        except subprocess.TimeoutExpired:
            self.proc.kill()
            raise Failure("server did not exit after stdin closed") from None
        stderr = self.proc.stderr.read().decode(errors="replace").strip()
        if code != 0:
            raise Failure(f"exit status {code}: {stderr}")


def check(command, project):
    session = Session(command)
    try:
        init = session.send("initialize", dict(protocolVersion="2025-06-18", capabilities={},
                                               clientInfo=dict(name="smoke_mcp", version="1")))
        if init.get("protocolVersion") != "2025-06-18" or init.get("serverInfo", {}).get("name") != "crypto-cbom":
            raise Failure(f"initialize: unexpected result {init}")
        session.send("notifications/initialized", notify=True)
        names = {t["name"] for t in session.send("tools/list")["tools"]}
        if names != TOOLS:
            raise Failure(f"tools/list: {sorted(names)}")
        result = session.send("tools/call", dict(name="get_project_report", arguments=dict(project_id=project)))
        data = result.get("structuredContent")
        if result.get("isError") or not isinstance(data, dict):
            raise Failure(f"get_project_report: no structuredContent object: {result}")
        if json.loads(result["content"][0]["text"]) != data:
            raise Failure("get_project_report: text content differs from structuredContent")
        scores = data["scores"]
        dims = scores.get("dimensions") or {}
        if "grade" not in scores or scores.get("scope") not in ("full", "sdk_only"):
            raise Failure(f"scores without grade or scope: {scores}")
        if sorted(dims) != ["C", "F", "Q", "S"] or not all(isinstance(v, (int, float)) for v in dims.values()):
            raise Failure(f"scores.dimensions: {dims}")
        explanation = [text for texts in data["explanation"].values() for text in texts]
        if not explanation:
            raise Failure("empty explanation")
        session.close()
    finally:
        if session.proc.poll() is None:
            session.proc.kill()
    print(f"{' '.join(command[:-2])}: {project} grade={scores['grade']} scope={scores['scope']} "
          f"dimensions={json.dumps(dims)} status={scores['status']}")
    print(f"  explanation: {explanation[0]}")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--db", required=True, help="SQLite database built by `make build-db`")
    parser.add_argument("--project", default="ethereum")
    args = parser.parse_args(argv)
    cbom = shutil.which("cbom")
    launchers = [[sys.executable, "-m", "cbom", "mcp"]] + ([[cbom, "mcp"]] if cbom else [])
    if not cbom:
        print("cbom is not on PATH; checking `python -m cbom mcp` only", file=sys.stderr)
    try:
        for launcher in launchers:
            check([*launcher, "--db", args.db], args.project)
    except (Failure, KeyError, ValueError) as exc:
        print(f"smoke_mcp: FAILED: {exc}", file=sys.stderr)
        return 1
    print("smoke_mcp: OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
