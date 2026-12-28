import { useMemo, useState } from 'react'
import { DataTable, type Column, type SortState } from '../../components/DataTable'
import { Panel } from '../../components/Panel'
import { PostQuote } from '../../components/PostQuote'
import { Term } from '../../components/Term'
import { MiniBar } from '../../components/viz'
import { useT } from '../../i18n'
import type { Direction } from '../../lib/funders'
import { href, navigate } from '../../router'
import { useStore } from '../../store'
import { AlgoLinks, CATEGORY_COLOR, KindChip, usePts, type Model } from './shared'

/** Default order (design-5 §6.2): directions with events by points, then the others by production projects. */
const rankOf = (m: Model) => new Map(m.order.map((d, i) => [d.id, i]))

export function Research({ m }: { m: Model }) {
  const { t, lang, num, category } = useT()
  const { pts } = usePts()
  const mode = useStore(s => s.mode)
  const [sort, setSort] = useState<SortState>({ key: 'rank', desc: false })
  const rank = rankOf(m)
  const maxPts = Math.max(1, ...m.d.directions.map(d => d.points ?? 0))
  const catIndex = new Map(m.idx.categories.map((c, i) => [c, i]))
  const cols = useMemo<Column<Direction>[]>(() => [
    { key: 'rank', header: '#', width: '44px', align: 'right', sort: d => rank.get(d.id) ?? 99, render: d => <span className="num muted">{(rank.get(d.id) ?? 0) + 1}</span> },
    { key: 'title', header: t('fund.col.direction'), width: 'minmax(220px, 1.5fr)', sort: d => d.title[lang],
      render: d => <div className="fund-dir"><span className="cell-strong ellipsis" title={d.title[lang]}>{d.title[lang]}</span>
        {mode !== 'expert' ? <span className="cat-sub ellipsis" title={d.question[lang]}>{d.question[lang]}</span>
          : <span className="cat-sub mono ellipsis">{d.by_event.map(e => e[0]).join(' · ') || '—'}</span>}</div> },
    { key: 'kind', header: t('fund.col.kind'), width: '90px', sort: d => d.kind, render: d => <KindChip kind={d.kind} /> },
    { key: 'prod', header: t('fund.col.prod'), width: '110px', align: 'right', sort: d => d.prod, render: d => <span className="num">{num(d.prod)}</span> },
    { key: 'events', header: t('fund.col.events'), width: '110px', align: 'right', sort: d => d.events ?? -1, render: d => <span className="num">{d.events == null ? '—' : num(d.events)}</span> },
    { key: 'points', header: <Term id="modelled-risk-points">{t('fund.col.points')}</Term>, width: '150px', align: 'right', sort: d => d.points ?? -1,
      render: d => <MiniBar value={d.points} max={maxPts} color="var(--accent)" width={56} format={v => pts(v)} /> },
    { key: 'cats', header: t('fund.col.cats'), width: 'minmax(160px, 1fr)', sort: d => d.cats[0]?.[1] ?? 0,
      render: d => <span className="fund-cats" title={d.cats.map(([c, n]) => `${category(c)} ${n}`).join(' · ')}>
        {d.cats.map(([c, n]) => <i key={c} style={{ flex: n, background: CATEGORY_COLOR[(catIndex.get(c) ?? 0) % CATEGORY_COLOR.length] }} />)}</span> },
    { key: 'algos', header: t('tbl.primitives'), width: 'minmax(240px, 1.1fr)', sort: d => d.algos.length, render: d => <AlgoLinks m={m} algos={d.algos} n={2} /> },
  ], [m, mode, t, lang, num, pts, maxPts, category, rank, catIndex])
  return <>
    <Panel title={t('fund.dirs.title')} count={num(m.d.directions.length)} flush testid="fund-dirs">
      <p className="muted small cex-pad">{t('fund.dirs.rule')}</p>
      <DataTable testid="fund-dirs-table" rows={m.d.directions} columns={cols} rowKey={d => d.id} sort={sort} onSort={setSort}
        onRow={d => navigate(href(lang, 'funders', '', { tab: 'research', direction: d.id }))} rowHeight={56} maxHeight={640} minWidth={1120} />
      <ul className="fund-legend cex-pad" aria-label={t('fund.col.cats')}>{m.idx.categories.map((c, k) =>
        <li key={c}><i style={{ background: CATEGORY_COLOR[k % CATEGORY_COLOR.length] }} />{category(c)}</li>)}</ul>
      <p className="muted small cex-pad" data-testid="fund-screening">{t('fund.dirs.screening', { u: m.d.constants.min_usage, d: m.d.constants.min_damage })}</p>
    </Panel>
    <Panel title={t('fund.oq.title')} count={num(m.d.open_questions.length)} flush testid="fund-open">
      <p className="muted small cex-pad">{t('fund.oq.lede')}</p>
      <div className="table-scroll"><table className="table bld-mini cex-wrap" data-testid="fund-open-table" style={{ minWidth: 720 }}>
        <thead><tr><th>{t('fund.col.question')}</th><th>{t('fund.col.passage')}</th></tr></thead>
        <tbody>{m.d.open_questions.map(q => <tr key={q.id}>
          <td className="cell-strong fund-oq-title">{q.title[lang]}</td>
          <td><PostQuote post={m.post.get(q.post)} q={q} /></td>
        </tr>)}</tbody>
      </table></div>
      <p className="muted small cex-pad">{t('fund.oq.note')}</p>
    </Panel>
  </>
}
