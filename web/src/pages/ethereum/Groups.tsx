import { useMemo, useState } from 'react'
import { quantumKeys } from '../../components/Catalog'
import { DataTable, sortRows, type Column, type SortState } from '../../components/DataTable'
import { ExportButton } from '../../components/ExportButton'
import { KV } from '../../components/KV'
import { Tip } from '../../components/kit'
import { Panel } from '../../components/Panel'
import { SplitView } from '../../components/SplitView'
import { GradeBadge } from '../../components/report'
import { qColor } from '../../components/ui'
import { MiniBar } from '../../components/viz'
import { EV } from '../../data'
import { useT } from '../../i18n'
import { pkgName } from '../../lib/deps'
import { latestPost, sectionGroups, type EthGroup, type Signal } from '../../lib/ethereum'
import { href, navigate } from '../../router'
import { useStore } from '../../store'
import type { Model } from './model'
import { GradeBar } from './Overview'
import { EthTable, LibLink, ProjectCell, SignalChips, useTouch } from './table'

const PRODUCTION = EV.dep | EV.path | EV.source | EV.onchain

interface MemberRow { pid: string; name: string; category: string; grade: string; signals: Signal[]; prims: number; concerns: string[]; alone: string | null }

export function Groups({ m, group }: { m: Model; group: string | null }) {
  const { t, lang, num } = useT()
  const groups = sectionGroups(m.eth)
  const selected = group && m.group.has(group) ? group : groups[0].id
  return <>
    <p className="bld-lede">{t('eth.groups.lede')}</p>
    <SplitView selected={selected} detail={<GroupDetail key={selected} m={m} g={m.group.get(selected)!} />}
      rows={groups.map(g => ({ key: g.id, node: <a href={href(lang, 'ethereum', '', { tab: 'groups', group: g.id })}
        aria-current={g.id === selected ? 'true' : undefined} className="eth-group-row"
        onClick={e => { e.preventDefault(); navigate(href(lang, 'ethereum', '', { tab: 'groups', group: g.id }), true) }}>
        <span className="cell-strong">{g.title[lang]}</span><span className="num muted">{num(g.members.length)}</span>
      </a> }))} />
    <p className="muted small">{t('eth.groups.cex', { n: num(m.eth.groups.filter(g => !g.section).reduce((n, g) => n + g.members.length, 0)) })}
      {' '}<a href={href(lang, 'type', 'CEX')}>{t('nav.CEX')} →</a></p>
  </>
}

function GroupDetail({ m, g }: { m: Model; g: EthGroup }) {
  const { t, lang, num, pct, category } = useT()
  const mode = useStore(s => s.mode)
  const touch = useTouch()
  const [sort, setSort] = useState<SortState>({ key: 'concerns', desc: true })
  const s = m.stats.get(g.id)!
  const aloneOf = useMemo(() => {
    const out = new Map<string, string>()
    for (const sp of m.idx.summary.single_points) for (const p of sp.projects) if (!out.has(p)) out.set(p, sp.lib)
    return out
  }, [m])
  const rows = useMemo<MemberRow[]>(() => g.members.map(([pid, signals]) => {
    const p = m.idx.projectById.get(pid)
    const sc = m.idx.scores.get(pid)
    return {
      pid, name: p?.name ?? pid, category: p?.category ?? 'Other', grade: sc?.status === 'scored' && sc.grade ? sc.grade : '?', signals,
      prims: [...(m.idx.masks.get(pid) ?? [])].filter(([, mask]) => mask & PRODUCTION).length,
      concerns: m.touched.get(pid) ?? [], alone: aloneOf.get(pid) ?? null,
    }
  }), [g, m, aloneOf])
  const cols: Column<MemberRow>[] = [
    { key: 'name', header: t('kind.project'), width: 'minmax(180px, 1.2fr)', sort: r => r.name, render: r => <ProjectCell m={m} id={r.pid} /> },
    { key: 'cat', header: t('tbl.category'), width: '110px', sort: r => r.category, render: r => <span className="muted">{category(r.category)}</span> },
    { key: 'grade', header: t('tbl.grade'), width: '76px', sort: r => r.grade, render: r => <GradeBadge grade={r.grade === '?' ? null : r.grade as never} size="sm" /> },
    { key: 'signals', header: t('eth.col.signals'), width: '230px', sort: r => r.signals.join(), render: r => <SignalChips signals={r.signals} /> },
    { key: 'prims', header: t('eth.col.prims'), width: '110px', align: 'right', sort: r => r.prims, render: r => <span className="num">{r.prims || '—'}</span> },
    { key: 'concerns', header: t('eth.col.concernsHit'), width: '120px', align: 'right', sort: r => r.concerns.length,
      render: r => r.concerns.length
        ? <Tip content={<span className="eth-tip">{r.concerns.map(id => <span key={id}>{m.concern.get(id)?.title[lang]}</span>)}</span>}>
            <span className="num cell-strong" tabIndex={0}>{num(r.concerns.length)}</span></Tip>
        : <span className="faint">—</span> },
    { key: 'alone', header: t('eth.col.aloneLib'), width: 'minmax(170px, 1fr)', sort: r => r.alone ?? '', render: r => r.alone ? <LibLink id={r.alone} eco={false} /> : <span className="faint">—</span> },
  ]
  const concernRows = g.concerns.map(([id, n]) => ({ c: m.concern.get(id)!, n })).filter(r => r.c)
    .sort((a, b) => b.n - a.n || latestPost(m.eth, b.c).localeCompare(latestPost(m.eth, a.c)))
  const release = m.idx.summary.generated_at.slice(0, 10)
  const algoName = (id: string) => m.idx.algoById.get(id)?.name ?? id
  return (
    <div className="eth-group" data-testid="eth-group" data-group={g.id}>
      <Panel kicker={t('eth.tab.groups')} title={g.title[lang]} count={num(g.members.length)}>
        <p className="eth-criterion">{g.criterion[lang]}</p>
        <p className="muted small">{t('eth.rule')}: {g.rule_text[lang]}</p>
        {g.include.length > 0 && <ul className="eth-reasons">
          {g.include.map(r => <li key={r.id}><span className="cell-strong">{m.idx.projectById.get(r.id)?.name ?? r.id}</span>
            <span className="muted"> · {t('eth.included')}: {r.why[lang]} </span><a href={r.url} target="_blank" rel="noopener noreferrer">{t('eth.evidence')} ↗</a></li>)}
        </ul>}
        {g.excluded.length > 0 && <ul className="eth-reasons">
          {g.excluded.map(([id, why]) => <li key={id}><span className="cell-strong">{m.idx.projectById.get(id)?.name ?? id}</span>
            <span className="muted"> · {t('eth.excluded')}: {why[lang]}</span></li>)}
        </ul>}
        {mode === 'expert' && <pre className="mono small eth-rule-json">{JSON.stringify(g.rule)}</pre>}
        <KV cols={2} items={[
          { k: t('eth.col.members'), v: <span className="num">{num(s.members)}</span> },
          { k: t('eth.col.graded'), v: <span className="eth-kv-grade"><span className="num">{num(s.graded)}</span> <GradeBar grades={s.grades} total={s.graded} /></span> },
          { k: t('eth.col.shor'), v: <MiniBar value={s.shor} max={s.members} color="var(--q-shor)" width={80} format={v => `${num(v)} (${pct(s.members ? v / s.members : 0)})`} /> },
          { k: t('eth.topPrims'), wide: true, v: <span className="cat-algos">{g.algos.map(([a, n]) => {
            const q = m.idx.algoById.get(a)?.quantum ?? 'unknown'
            return <a key={a} href={href(lang, 'primitive', a)} title={`${algoName(a)} · ${t(quantumKeys[q])}`}><i style={{ background: qColor(q) }} />
              <span className="ellipsis">{algoName(a)}</span> <span className="muted num">{num(n)}</span></a>
          })}</span> },
        ]} />
      </Panel>
      <section className="eth-sub">
        <div className="bld-section-head"><h3 className="sub-h">{t('eth.members')}</h3>
          <ExportButton view={`ethereum-${g.id}`} releaseDate={release} count={rows.length}
            head={[t('csv.projectId'), t('kind.project'), t('tbl.category'), t('tbl.grade'), t('eth.col.signals'), t('eth.col.prims'), t('eth.col.concernsHit'), t('eth.col.aloneLib')]}
            rows={() => sortRows(rows, cols, sort).map(r => [r.pid, r.name, r.category, r.grade, r.signals.join('; '), r.prims, r.concerns.join('; '), r.alone ?? ''])} /></div>
        <DataTable testid="eth-members" rows={rows} columns={cols} rowKey={r => r.pid} sort={sort} onSort={setSort}
          onRow={r => navigate(href(lang, 'project', r.pid))} maxHeight={560} minWidth={1040} />
        <p className="muted small">{t('eth.sig.note')}</p>
      </section>
      {concernRows.length > 0 && <section className="eth-sub">
        <h3 className="sub-h">{t('eth.groupConcerns')}</h3>
        <EthTable testid="eth-group-concerns" rows={concernRows} rowKey={r => r.c.id} maxHeight={480} minWidth={700}
          onRow={r => navigate(href(lang, 'ethereum', '', { tab: 'concerns', concern: r.c.id }))}
          columns={[
            { key: 'title', header: t('eth.col.concern'), width: 'minmax(280px, 2fr)', sort: r => r.c.title[lang], render: r => <span className="ellipsis cell-strong" title={r.c.title[lang]}>{r.c.title[lang]}</span> },
            touch<{ c: (typeof concernRows)[number]['c']; n: number }>(r => r.n, () => g.members.length),
            { key: 'date', header: t('eth.col.latest'), width: '110px', sort: r => latestPost(m.eth, r.c), render: r => <span className="mono muted">{latestPost(m.eth, r.c)}</span> },
          ]} />
      </section>}
      {g.alone.length > 0 && <section className="eth-sub">
        <h3 className="sub-h">{t('eth.groupAlone')}</h3>
        <div className="table-scroll"><table className="table bld-mini">
          <thead><tr><th>{t('kind.library')}</th><th className="r">{t('eth.col.aloneMembers')}</th><th></th></tr></thead>
          <tbody>{g.alone.map(([lib, n]) => <tr key={lib}><td><LibLink id={lib} /></td><td className="r num">{num(n)}</td>
            <td><a href={href(lang, 'builders', '', { tab: 'impact', lib })}>{t('bld.blastBtn')} →</a></td></tr>)}</tbody>
        </table></div>
        <p className="muted small">{t('eth.groupAlone.note', { lib: pkgName(g.alone[0][0]) })}</p>
      </section>}
    </div>
  )
}
