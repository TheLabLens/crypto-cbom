"""Render the claim/dependency comparison from a built DuckDB snapshot."""
from urllib.parse import quote
import duckdb

from ingest_ecosystems import atomic
from validate import ROOT


def generate(db):
    lines = ["# 官网宣称 vs. 代码实际依赖交叉验证报告", "",
             "项目取自多源暂存目录，按优先分审核并限定为有已核实核心仓库的样本。"
             "按可解析的提交固定仓库快照，遍历目录树中的全部支持清单，包括示例和测试目录。"
             "锁文件可能包含测试工具、可选功能或传递依赖。库到原语的映射表示依赖具备该能力，运行时调用仍需代码核对。"]

    def table(title, query, note="", format_row=None, labels=None):
        result = db.execute(query)
        labels = labels or [field[0] for field in result.description]
        lines.extend(["", "## " + title, ""])
        if note:
            lines.extend([note, ""])
        lines.extend(["| " + " | ".join(labels) + " |", "| " + " | ".join("---" for _ in labels) + " |"])
        for row in result.fetchall():
            if format_row:
                row = format_row(row)
            lines.append("| " + " | ".join(str(v).replace("|", "\\|").replace("\n", " ") for v in row) + " |")

    table("总体统计", """
        SELECT (SELECT count(*) FROM projects) 项目, (SELECT count(*) FROM repositories) 仓库,
               (SELECT count(*) FROM crypto_libs) 加密库, (SELECT count(*) FROM algorithms) 算法原语,
               (SELECT count(*) FROM repo_lib_deps) 依赖记录, (SELECT count(*) FROM project_algo_claims) 官网宣称,
               (SELECT count(DISTINCT project_id) FROM project_algo_claims) 有宣称项目
    """)
    table("扫描范围", """
        SELECT count(DISTINCT project_id) 扫描项目, count(*) 登记快照, count(*) FILTER (WHERE scan_status='complete') 完整解析仓库, sum(parsed_manifest_count) 读取清单,
               sum(tree_truncated) 目录树被截断仓库,
               (SELECT count(DISTINCT project_id) FROM repositories JOIN repo_lib_deps USING(repo_id)) 检出项目
        FROM scan_snapshots JOIN repositories USING(repo_id)
    """, "扫描支持 Cargo、Go、npm、Yarn、pnpm、Git 子模块及 Foundry 清单。"
         "空清单、目录树截断、其他语言及手写实现均可能造成漏检。")
    table("核心库识别覆盖率", """
        WITH units AS (
            SELECT '不同 PURL' 口径, max(recognized) hit FROM v_project_lib_coverage GROUP BY package_purl
            UNION ALL SELECT '项目 × PURL', recognized FROM v_project_lib_coverage
        ) SELECT 口径, sum(hit) 已识别, count(*) 候选, count(*)-sum(hit) 待映射,
                 printf('%.2f%%',100.0*avg(hit)) 识别率 FROM units GROUP BY 口径 ORDER BY 口径
    """, "分母取冻结清单中命中暂存候选、正式库或密码学名称规则的包，扣除经审核的编码、类型、协议集成等非核心项。"
         "其余未决候选全部计入分母。该指标衡量候选集内的识别能力，名称规则可能漏掉候选集外的包。")
    table("算法族占比", """
        SELECT family 算法族, count(*) 目录原语, printf('%.2f%%',100.0*count(*)/sum(count(*)) OVER ()) 目录占比,
               (SELECT count(DISTINCT d.project_id) FROM v_project_detected_algos d WHERE d.family=a.family) 检出项目
        FROM algorithms a GROUP BY family ORDER BY count(*) DESC, family
    """)
    table("高频加密库", """
        SELECT row_number() OVER (ORDER BY count(DISTINCT project_id) DESC, package_purl) 排名,
               package_purl 加密库, count(DISTINCT project_id) 检出项目
        FROM repo_lib_deps JOIN repositories USING(repo_id) GROUP BY package_purl ORDER BY 排名 LIMIT 20
    """, "以含该库的不同项目数排序，跨仓库、版本及清单去重。")
    table("高频算法原语", """
        SELECT row_number() OVER (ORDER BY count(*) DESC, algo_id) 排名, algo_id 原语, count(*) 检出项目
        FROM v_project_detected_algos GROUP BY algo_id ORDER BY 排名 LIMIT 15
    """)
    table("差异总量", """
        SELECT status 对照状态, count(*) 项目原语对, count(DISTINCT project_id) 涉及项目
        FROM v_claim_vs_detected GROUP BY status ORDER BY status
    """, "both 表示两条证据轨均存在。claimed_only 可能来自手写或内联实现、文档时差、计划中的用途或清单覆盖不足。"
         "detected_only 表示已收录的官网宣称没有提及该原语。尚无官网宣称的项目也计入总量。")
    table("官网宣称但代码未检出", """
        SELECT DISTINCT v.project_id 项目, v.algo_id 原语, c.usage_context 用途, c.evidence_url 官网证据
        FROM v_claim_vs_detected v JOIN project_algo_claims c USING(project_id,algo_id)
        WHERE status='claimed_only' ORDER BY 项目, 原语, 用途, 官网证据
    """, format_row=lambda r: (*r[:3], f"[官网原文]({r[3]})"))
    def code_link(row):
        pid, algo, pkg, slug, sha, manifest = row
        return pid, algo, pkg, f"[{manifest}]({slug}/blob/{sha}/{quote(manifest)})"
    table("代码依赖存在但已收录官网宣称未提及", """
        WITH evidence AS (
          SELECT v.project_id, v.algo_id, d.package_purl, r.repo_url, d.scanned_commit_sha, d.manifest_path,
                 row_number() OVER (PARTITION BY v.project_id,v.algo_id ORDER BY
                     CASE d.dep_type WHEN 'direct' THEN 0 ELSE 1 END,
                     length(d.manifest_path), d.package_purl, r.repo_url, d.manifest_path, d.scanned_commit_sha) pick
          FROM v_claim_vs_detected v JOIN repositories r USING(project_id)
          JOIN repo_lib_deps d USING(repo_id) JOIN lib_algorithm_map m ON m.lib_id=d.package_purl AND m.algo_id=v.algo_id
          WHERE v.status='detected_only' AND EXISTS (SELECT 1 FROM project_algo_claims c WHERE c.project_id=v.project_id)
        ), by_algo AS (
          SELECT *, row_number() OVER (PARTITION BY algo_id ORDER BY md5(project_id || '/' || algo_id), project_id) AS example
          FROM evidence WHERE pick=1
        ), samples AS (
          SELECT *, row_number() OVER (PARTITION BY project_id ORDER BY md5(algo_id),algo_id) seq FROM by_algo WHERE example=1
        ) SELECT project_id 项目, algo_id 原语, package_purl 依赖库, repo_url 仓库, scanned_commit_sha 提交, manifest_path 清单
          FROM samples ORDER BY seq, project_id LIMIT 25
    """, "仅从已有官网宣称的项目取样。每种原语选一个项目，再按项目轮流展示，并链接到固定提交的清单。", code_link,
          ["项目", "原语", "依赖库", "清单证据"])
    table("抗量子暴露面", """
        WITH statuses(s) AS (VALUES ('vulnerable_shor'),('vulnerable_grover'),('quantum_safe'),('unknown'))
        SELECT s 量子状态, count(DISTINCT e.project_id) 任一证据项目,
               count(DISTINCT CASE WHEN claimed=1 THEN project_id END) 官网宣称项目,
               count(DISTINCT CASE WHEN detected=1 THEN project_id END) 代码依赖项目
        FROM statuses LEFT JOIN algorithms a ON a.quantum_status=s LEFT JOIN v_claim_vs_detected e USING(algo_id)
        GROUP BY s ORDER BY s
    """, "每个状态内按项目去重，同一项目可能出现在多行。quantum_safe 统计含相应原语的项目，"
         "传统原语仍可能共存；官网宣称含明确标为计划中的方案。")
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    with duckdb.connect(str(ROOT / "dist/crypto_cbom.duckdb"), read_only=True) as conn:
        report = generate(conn)
    with atomic(ROOT / "reports/claim_vs_detected.md") as out:
        out.write(report)
