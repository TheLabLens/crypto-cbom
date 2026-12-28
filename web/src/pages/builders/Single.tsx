import { useMemo, useState } from 'react'
import { quantumKeys } from '../../components/Catalog'
import { DataTable, sortRows, type Column, type SortState } from '../../components/DataTable'
import { ExportButton } from '../../components/ExportButton'
import { Segmented } from '../../components/kit'
import { ProjectName } from '../../components/ProjectLogo'
import { GradeBadge } from '../../components/report'
import { Term } from '../../components/Term'
import { qColor } from '../../components/ui'
import { MiniBar, ShareBar } from '../../components/viz'
import { useT } from '../../i18n'
import { aloneSummary, hasParent, pkgEco, pkgName, type AloneRow, type Kind } from '../../lib/deps'
import { href, navigate } from '../../router'
import { useStore } from '../../store'
import { KIND_COLOR, kindKey, uniq, type Model } from './model'

interface LibRow { i: number; id: string; n: number; users: number; fns: string[]; algos: string[]; points: number; known: number }
interface ProjRow { pid: string; name: string; category: string; grade: string; libs: number[]; top: AloneRow }

export function Single({ m }: { m: Model }) {
  const { t, lang, num, pct, category } = useT()
  const mode = useStore(s => s.mode)
  const [view, setView] = useState<'lib' | 'project'>('lib')
  const [libSort, setLibSort] = useState<SortState>({ key: 'n', desc: true })
  const [projSort, setProjSort] = useState<SortState>({ key: 'libs', desc: true })
  const { ix } = m
  const libRows = useMemo<LibRow[]>(() => [...ix.alone].map(([i, rows]) => {
    const projects = uniq(rows.map(r => r.project))
    return { i, id: ix.d.pkgs[i], n: projects.length, users: ix.users.get(i)?.size ?? 0,
      fns: uniq(rows.map(r => r.cls).filter(Boolean) as string[]), algos: uniq(rows.map(r => r.algo).filter(Boolean) as string[]),
      points: Math.round(10 * rows.reduce((s, r) => s + r.delta, 0)) / 10, known: projects.filter(p => hasParent(ix, i, p)).length }
  }), [ix])
  const projRows = useMemo<ProjRow[]>(() => [...ix.aloneByProject].map(([p, rows]) => {
    const pid = ix.d.projects[p]
    const s = m.idx.projectById.get(pid)
    return { pid, name: s?.name ?? pid, category: s?.category ?? 'Other', grade: m.idx.scores.get(pid)?.grade ?? '?',
      libs: uniq(rows.map(r => r.lib)), top: rows.reduce((a, r) => (r.delta > a.delta ? r : a)) }
  }), [ix, m.idx])
  const summary = useMemo(() => aloneSummary(ix), [ix])
  const algoName = (id: string) => m.idx.algoById.get(id)?.name ?? id
  const maxN = Math.max(1, ...libRows.map(r => r.n))
  const libCols: Column<LibRow>[] = [
    { key: 'name', header: t('kind.library'), width: 'minmax(210px, 1.2fr)', sort: r => pkgName(r.id),
      render: r => <div title={r.id}>
        <div className="cat-name"><span className="mono cell-strong ellipsis">{pkgName(r.id)}</span><span className="cat-eco">{pkgEco(r.id)}</span></div>
        {mode === 'expert' && <span className="cat-sub mono ellipsis">{r.id}</span>}
      </div> },
    { key: 'n', header: t('bld.col.aloneBy'), width: '150px', align: 'right', sort: r => r.n, render: r => <MiniBar value={r.n} max={maxN} color="var(--grade-E)" width={56} /> },
    { key: 'users', header: t('bld.col.projects'), width: '110px', align: 'right', sort: r => r.users, render: r => <span className="num">{num(r.users)}</span> },
    { key: 'share', header: t('bld.col.aloneShare'), width: '100px', align: 'right', sort: r => r.users ? r.n / r.users : 0,
      render: r => <span className="num muted">{r.users ? pct(r.n / r.users) : '—'}</span> },
    { key: 'fns', header: t('bld.col.functions'), width: '150px', sort: r => r.fns.join(), render: r => <span className="muted ellipsis">{r.fns.map(f => t(`fn.${f}`)).join(' · ')}</span> },
    { key: 'algos', header: t('tbl.primitives'), width: 'minmax(200px, 1fr)', sort: r => r.algos.length,
      render: r => <div className="cat-algos">{r.algos.slice(0, 2).map(a => {
        const q = m.idx.algoById.get(a)?.quantum ?? 'unknown'
        return <a key={a} href={href(lang, 'primitive', a)} title={`${algoName(a)} · ${t(quantumKeys[q])}`} onClick={e => e.stopPropagation()}>
          <i style={{ background: qColor(q) }} /><span className="ellipsis">{algoName(a)}</span></a>
      })}{r.algos.length > 2 && <span className="muted small">+{r.algos.length - 2}</span>}</div> },
    { key: 'points', header: t('bld.col.points'), width: '110px', align: 'right', sort: r => r.points, render: r => <span className="num">{r.points.toFixed(1)}</span> },
    { key: 'known', header: t('bld.col.known'), width: '110px', align: 'right', sort: r => r.n ? r.known / r.n : 0,
      render: r => <span className="num muted">{num(r.known)} / {num(r.n)}</span> },
  ]
  const projCols: Column<ProjRow>[] = [
    { key: 'name', header: t('kind.project'), width: 'minmax(190px, 1.1fr)', sort: r => r.name, render: r => <span className="cell-strong"><ProjectName id={r.pid} name={r.name} size={16} /></span> },
    { key: 'cat', header: t('tbl.category'), width: '120px', sort: r => r.category, render: r => <span className="muted">{category(r.category)}</span> },
    { key: 'grade', header: t('tbl.grade'), width: '84px', sort: r => r.grade, render: r => <GradeBadge grade={r.grade === '?' ? null : r.grade as never} size="sm" /> },
    { key: 'libs', header: t('bld.col.aloneLibs'), width: 'minmax(260px, 1.4fr)', sort: r => r.libs.length,
      render: r => <span className="bld-libs"><span className="num cell-strong">{num(r.libs.length)}</span>
        {r.libs.slice(0, 2).map(l => <a key={l} className="mono" href={href(lang, 'builders', '', { tab: 'impact', lib: ix.d.pkgs[l] })} onClick={e => e.stopPropagation()}>{pkgName(ix.d.pkgs[l])}</a>)}
        {r.libs.length > 2 && <span className="faint">+{r.libs.length - 2}</span>}</span> },
    { key: 'top', header: t('bld.col.topPoints'), width: 'minmax(220px, 1fr)', sort: r => r.top.delta,
      render: r => <span className="ellipsis"><span className="num">{r.top.delta.toFixed(1)}</span> <span className="muted mono">{pkgName(ix.d.pkgs[r.top.lib])}</span></span> },
  ]
  const release = m.idx.summary.generated_at.slice(0, 10)
  return <>
    <p className="bld-lede">{t('bld.single.lede')} <Term id="single-point" /> · <Term id="risk-points" /></p>
    <p className="muted small bld-cap" data-testid="bld-single-cap">{t('bld.single.cap')}{' '}
      <a href={href(lang, 'funders', '', { tab: 'method' })}>{t('bld.single.capLink')} →</a></p>
    <div className="bld-single-summary" data-testid="bld-single-summary">
      <p>{t('bld.single.summary', { pairs: num(summary.pairs), d: num(summary.byKind[0]), half: num(summary.half) })}</p>
      <ShareBar segments={summary.byKind.map((v, k) => ({ key: String(k), label: t(kindKey(k as Kind)), value: v, color: KIND_COLOR[k] }))} />
    </div>
    <div className="toolbar-row">
      <Segmented label={t('bld.single.view')} value={view} onChange={setView}
        options={[{ value: 'lib', label: t('bld.single.byLib', { n: num(libRows.length) }) }, { value: 'project', label: t('bld.single.byProject', { n: num(projRows.length) }) }]} />
      {view === 'lib'
        ? <ExportButton view="single-points-by-library" releaseDate={release} count={libRows.length}
            head={[t('csv.libId'), t('csv.library'), t('csv.eco'), t('bld.col.aloneBy'), t('bld.col.projects'), t('bld.col.functions'), t('csv.primitives'), t('bld.col.points'), t('bld.col.known'), t('csv.projectIds')]}
            rows={() => sortRows(libRows, libCols, libSort).map(r => [r.id, pkgName(r.id), pkgEco(r.id), r.n, r.users, r.fns.join('; '), r.algos.map(algoName).join('; '), r.points, r.known,
              uniq((ix.alone.get(r.i) ?? []).map(a => ix.d.projects[a.project])).join('; ')])} />
        : <ExportButton view="single-points-by-project" releaseDate={release} count={projRows.length}
            head={[t('csv.projectId'), t('kind.project'), t('tbl.category'), t('tbl.grade'), t('bld.col.aloneLibs'), t('csv.libId'), t('bld.col.topPoints')]}
            rows={() => sortRows(projRows, projCols, projSort).map(r => [r.pid, r.name, r.category, r.grade, r.libs.length, r.libs.map(l => ix.d.pkgs[l]).join('; '), r.top.delta])} />}
    </div>
    {view === 'lib'
      ? <DataTable testid="bld-single-libs" rows={libRows} columns={libCols} rowKey={r => r.id} sort={libSort} onSort={setLibSort}
          onRow={r => navigate(href(lang, 'builders', '', { tab: 'impact', lib: r.id }))} rowHeight={mode === 'expert' ? 58 : 48} maxHeight={680} minWidth={1100} />
      : <DataTable testid="bld-single-projects" rows={projRows} columns={projCols} rowKey={r => r.pid} sort={projSort} onSort={setProjSort}
          onRow={r => navigate(href(lang, 'project', r.pid))} rowHeight={48} maxHeight={680} minWidth={900} />}
  </>
}
