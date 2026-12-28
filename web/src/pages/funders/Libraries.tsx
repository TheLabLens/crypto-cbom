import { useMemo, useState } from 'react'
import { DataTable, sortRows, type Column, type SortState } from '../../components/DataTable'
import { ExportButton } from '../../components/ExportButton'
import { Tip } from '../../components/kit'
import { Panel } from '../../components/Panel'
import { Term } from '../../components/Term'
import { MiniBar } from '../../components/viz'
import { useT } from '../../i18n'
import type { LibRow } from '../../lib/funders'
import { href, navigate } from '../../router'
import { useStore } from '../../store'
import { AlgoLinks, LibLink, ProjectCell, usePts, type Model } from './shared'

function Version({ v }: { v: string | null }) {
  const { t } = useT()
  if (!v) return <span className="faint">—</span>
  const pre = /^0\./.test(v)
  return <span className="fund-version"><span className="mono ellipsis" title={v}>{v.length > 14 ? `${v.slice(0, 12)}…` : v}</span>
    {pre && <span className="chip fund-pre" title={t('fund.pre.d')}>{t('fund.pre')}</span>}</span>
}

export function Libraries({ m }: { m: Model }) {
  const { t, lang, num } = useT()
  const { pts, share } = usePts()
  const mode = useStore(s => s.mode)
  const [sort, setSort] = useState<SortState>({ key: 'points', desc: true })
  const c = m.d.counts
  const k = m.d.constants
  const w = (v: number | null | undefined) => v == null ? '—' : v.toFixed(1)
  const maxPts = Math.max(1, ...m.rows.map(r => r.points))
  const cols = useMemo<Column<LibRow>[]>(() => [
    { key: 'rank', header: '#', width: '40px', align: 'right', sort: r => r.rank, render: r => <span className="num muted">{r.rank}</span> },
    { key: 'name', header: t('kind.library'), width: 'minmax(176px, 1.7fr)', sort: r => r.name,
      render: r => <div title={r.id}><LibLink m={m} id={r.id} />{mode === 'expert' && <span className="cat-sub mono ellipsis">{r.id}</span>}</div> },
    { key: 'points', header: <Term id="modelled-risk-points">{t('fund.col.points')}</Term>, width: '120px', align: 'right', sort: r => r.points,
      render: r => <MiniBar value={r.points} max={maxPts} color="var(--grade-E)" width={40} format={v => pts(v)} /> },
    { key: 'alone', header: t('bld.col.aloneBy'), width: '100px', align: 'right', sort: r => r.alone, render: r => <span className="num">{num(r.alone)}</span> },
    { key: 'users', header: t('fund.col.users'), width: '130px', align: 'right', sort: r => r.users, render: r => <span className="num">{num(r.users)}</span> },
    { key: 'direct', header: <Tip content={t('fund.col.direct.d')}><span tabIndex={0}>{t('fund.col.direct')}</span></Tip>, width: '76px', align: 'right',
      sort: r => r.direct, render: r => <span className="num muted">{num(r.direct)}</span> },
    { key: 'algos', header: t('tbl.primitives'), width: 'minmax(110px, 0.8fr)', sort: r => r.algos.join(), render: r => <AlgoLinks m={m} algos={r.algos} n={2} /> },
    { key: 'fns', header: t('bld.col.functions'), width: '104px', sort: r => r.fns.join(), render: r => <span className="muted ellipsis">{r.fns.map(f => t(`fn.${f}`)).join(' · ')}</span> },
    { key: 'version', header: t('fund.col.version'), width: '112px', sort: r => r.version ?? '', render: r => <Version v={r.version} /> },
    { key: 'repo', header: t('fund.col.repo'), width: '112px', sort: r => r.repo ? 1 : 0,
      render: r => r.repo ? <a href={r.repo} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}>{t('fund.repo')} ↗</a> : <span className="faint">—</span> },
  ], [m, mode, t, num, pts, maxPts])
  const release = m.idx.summary.generated_at.slice(0, 10)
  return <>
    <Panel title={t('fund.libs.title')} count={num(m.rows.length)} flush testid="fund-libs">
      <p className="cex-pad fund-summary" data-testid="fund-libs-summary">{t('fund.libs.summary', {
        total: pts(c.s_points), shor: pts(c.s_points_shor), share: share(c.s_share_shor), base: share(c.prod_share_shor),
        top10: share(c.top10_share), pairs: num(c.pairs), n: num(c.libs) })}</p>
      <p className="cex-pad" data-testid="fund-libs-go">{t('fund.libs.go', { go: num(c.top10_go) })}</p>
      <p className="muted small cex-pad">{t('fund.libs.why', { damage: w(k.min_damage), sign: w(k.role_weight.Signature), kex: w(k.role_weight['Key-Agreement']), commit: w(k.role_weight.Commitment), hash: w(k.role_weight.Hash) })} <a href={href(lang, 'funders', '', { tab: 'method' })}>{t('fund.tab.method')} →</a></p>
      <div className="toolbar-row cex-pad">
        <span className="muted small">{t('fund.libs.rule')}</span>
        <ExportButton view="funders-libraries" releaseDate={release} count={m.rows.length}
          head={[t('csv.libId'), t('csv.library'), t('csv.eco'), t('fund.col.points'), t('bld.col.aloneBy'), t('fund.col.users'), t('fund.col.direct'), t('csv.primitives'), t('bld.col.functions'), t('fund.col.version'), t('fund.col.repo')]}
          rows={() => sortRows(m.rows, cols, sort).map(r => [r.id, r.name, r.eco, r.points, r.alone, r.users, r.direct, r.algos.join('; '), r.fns.join('; '), r.version ?? '', r.repo ?? ''])} />
      </div>
      <DataTable testid="fund-libs-table" rows={m.rows} columns={cols} rowKey={r => r.id} sort={sort} onSort={setSort}
        onRow={r => navigate(href(lang, 'builders', '', { tab: 'impact', lib: r.id }))} rowHeight={mode === 'expert' ? 58 : 48} maxHeight={640} minWidth={1040} />
      <p className="muted small cex-pad" data-testid="fund-libs-nodata">{t('fund.libs.nodata')}</p>
    </Panel>
    <Panel title={t('fund.pq.title')} count={num(m.d.pq_libs.length)} flush testid="fund-pq">
      <p className="muted small cex-pad">{t('fund.pq.lede')}</p>
      <div className="table-scroll"><table className="table bld-mini" data-testid="fund-pq-table" style={{ minWidth: 900 }}>
        <thead><tr><th>{t('kind.library')}</th><th>{t('fund.col.pqAlgos')}</th><th className="r">{t('fund.col.users')}</th>
          <th className="r">{t('fund.col.direct')}</th><th>{t('fund.col.version')}</th><th>{t('fund.col.pqAlone')}</th></tr></thead>
        <tbody>{m.d.pq_libs.map(([id, algos, users, direct, version, alone]) => <tr key={id}>
          <td><LibLink m={m} id={id} /></td><td><AlgoLinks m={m} algos={algos} n={3} /></td>
          <td className="r num">{num(users)}</td><td className="r num">{num(direct)}</td><td><Version v={version} /></td>
          <td>{alone.length ? <span className="cex-stacks">{alone.map(p => <ProjectCell key={p} m={m} id={p} />)}</span> : <span className="faint">—</span>}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="muted small cex-pad">{t('fund.pq.note')}</p>
    </Panel>
  </>
}
