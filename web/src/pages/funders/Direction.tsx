import { useMemo, useState } from 'react'
import { DataTable, sortRows, type Column, type SortState } from '../../components/DataTable'
import { ExportButton } from '../../components/ExportButton'
import { KV } from '../../components/KV'
import { Panel } from '../../components/Panel'
import { PostQuote } from '../../components/PostQuote'
import { GradeBadge } from '../../components/report'
import { ShareBar } from '../../components/viz'
import { useT } from '../../i18n'
import { href, navigate } from '../../router'
import { AlgoLinks, CATEGORY_COLOR, DirectionLink, KindChip, ProjectCell, usePts, type Model } from './shared'

interface Row { pid: string; name: string; category: string; grade: string; points: number | null }

export function Direction({ m, id }: { m: Model; id: string }) {
  const { t, lang, num, category } = useT()
  const { pts } = usePts()
  const d = m.d.directions.find(x => x.id === id)!
  const measured = d.points != null
  const [sort, setSort] = useState<SortState>(measured ? { key: 'points', desc: true } : { key: 'name', desc: false })
  const rows = useMemo<Row[]>(() => d.projects.map(([pid, points]) => {
    const p = m.idx.projectById.get(pid)
    const sc = m.idx.scores.get(pid)
    return { pid, name: p?.name ?? pid, category: p?.category ?? 'Other', points, grade: sc?.status === 'scored' && sc.grade ? sc.grade : '?' }
  }), [d, m])
  const cols: Column<Row>[] = [
    { key: 'name', header: t('kind.project'), width: 'minmax(190px, 1.3fr)', sort: r => r.name, render: r => <ProjectCell m={m} id={r.pid} /> },
    { key: 'cat', header: t('tbl.category'), width: '120px', sort: r => r.category, render: r => <span className="muted">{category(r.category)}</span> },
    { key: 'grade', header: t('tbl.grade'), width: '80px', sort: r => r.grade, render: r => <GradeBadge grade={r.grade === '?' ? null : r.grade as never} size="sm" /> },
    { key: 'points', header: measured ? t('fund.col.points') : t('fund.col.use'), width: '140px', align: 'right', sort: r => r.points ?? -1,
      render: r => r.points == null ? <span className="muted">{t('fund.inProd')}</span> : <span className="num">{pts(r.points)}</span> },
  ]
  const catIndex = new Map(m.idx.categories.map((c, i) => [c, i]))
  const release = m.idx.summary.generated_at.slice(0, 10)
  const eventLabel = (e: string) => e === 'quantum' ? t('fund.event.quantum') : e
  return (
    <div className="fund-direction" data-testid="fund-direction" data-direction={d.id}>
      <a className="bld-back" href={href(lang, 'funders', '', { tab: 'research' })}>← {t('fund.allDirections')}</a>
      <Panel kicker={t('fund.direction')} title={d.title[lang]} actions={<KindChip kind={d.kind} />}>
        <p className="eth-summary"><span className="tag">{t('fund.question')}</span> {d.question[lang]}</p>
        <KV cols={2} items={[
          { k: t('fund.col.prod'), v: <span className="num">{num(d.prod)}</span>, testid: 'fund-kv-prod' },
          { k: t('fund.col.events'), v: <span className="num">{d.events == null ? '—' : num(d.events)}</span>, testid: 'fund-kv-events' },
          { k: t('fund.col.points'), v: <span className="num">{pts(d.points)}</span>, testid: 'fund-kv-points' },
          { k: t('fund.col.kind'), v: <KindChip kind={d.kind} /> },
          { k: t('tbl.primitives'), v: <AlgoLinks m={m} algos={d.algos} n={16} />, wide: true },
          { k: measured ? t('fund.catsEvents') : t('fund.catsProd'), wide: true,
            v: <ShareBar testid="fund-direction-cats" segments={d.cats.map(([c, n]) => ({ key: c, label: category(c), value: n, color: CATEGORY_COLOR[(catIndex.get(c) ?? 0) % CATEGORY_COLOR.length] }))} /> },
        ]} />
        {d.by_event.length > 0 && <div className="table-scroll"><table className="table bld-mini" data-testid="fund-by-event" style={{ minWidth: 420 }}>
          <thead><tr><th>{t('fund.col.event')}</th><th className="r">{t('fund.col.events')}</th><th className="r">{t('fund.col.points')}</th></tr></thead>
          <tbody>{d.by_event.map(([e, n, p]) => <tr key={e}><td className="mono">{eventLabel(e)}</td><td className="r num">{num(n)}</td><td className="r num">{pts(p)}</td></tr>)}</tbody>
        </table></div>}
        {!measured && <p className="muted small">{t('fund.noEvents')}</p>}
        {d.quotes.length > 0 && <>
          <h4 className="eth-h4">{t('fund.quotes')}</h4>
          <div className="eth-quotes">{d.quotes.map((q, i) => <PostQuote key={i} post={m.post.get(q.post)} q={q} />)}</div>
        </>}
        {d.links.length > 0 && <ul className="bld-related fund-links">{d.links.map((ln, i) => <li key={i}><DirectionLink link={ln} /></li>)}</ul>}
        <p className="muted small" data-testid="fund-direction-gap"><span className="tag">{t('fund.gap')}</span> {d.gap[lang]}</p>
      </Panel>
      <section className="eth-sub">
        <div className="bld-section-head"><h3 className="sub-h">{t(measured ? 'fund.dir.projects' : 'fund.dir.projectsProd', { n: num(rows.length) })}</h3>
          <ExportButton view={`funders-direction-${d.id}`} releaseDate={release} count={rows.length}
            head={[t('csv.projectId'), t('kind.project'), t('tbl.category'), t('tbl.grade'), t('fund.col.points')]}
            rows={() => sortRows(rows, cols, sort).map(r => [r.pid, r.name, r.category, r.grade, r.points ?? ''])} /></div>
        <DataTable testid="fund-direction-projects" rows={rows} columns={cols} rowKey={r => r.pid} sort={sort} onSort={setSort}
          onRow={r => navigate(href(lang, 'project', r.pid))} maxHeight={520} minWidth={640} />
      </section>
    </div>
  )
}
