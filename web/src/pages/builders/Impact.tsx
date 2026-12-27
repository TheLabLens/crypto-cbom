import { useMemo, useState } from 'react'
import { CatalogSearch, SinglePointTag, quantumKeys } from '../../components/Catalog'
import { DataTable, sortRows, type Column, type SortState } from '../../components/DataTable'
import { ExportButton } from '../../components/ExportButton'
import { Icon } from '../../components/Icons'
import { RiskTag } from '../../components/Metrics'
import { KV } from '../../components/KV'
import { Panel } from '../../components/Panel'
import { ProjectName } from '../../components/ProjectLogo'
import { GradeBadge } from '../../components/report'
import { Term } from '../../components/Term'
import { Notice, qColor } from '../../components/ui'
import { MiniBar, ShareBar } from '../../components/viz'
import { GRADES, type Library } from '../../data'
import { useT } from '../../i18n'
import { libraryMatches } from '../../lib/catalog'
import { blast, pkgEco, pkgName, type AloneRow, type Kind } from '../../lib/deps'
import { href, navigate } from '../../router'
import { useStore } from '../../store'
import { ChainCell } from './ChainPath'
import { chainCache, KIND_COLOR, KIND_RAW, kindKey, uniq, type Model } from './model'

const CATEGORY_COLOR = ['var(--ev-dep)', 'var(--ev-onchain)', 'var(--ev-source)', 'var(--ev-search)', 'var(--ev-path)',
  'var(--ev-claim)', 'var(--q-shor)', 'var(--q-safe)', 'var(--accent)', 'var(--text-2)', 'var(--line-strong)']

export function Impact({ m, lib }: { m: Model; lib: string | null }) {
  return lib ? <LibraryImpact m={m} id={lib} /> : <Ranking m={m} />
}

function useAlgoLinks(m: Model) {
  const { t, lang } = useT()
  return (algos: string[], n = 3) => <div className="cat-algos">
    {algos.slice(0, n).map(id => {
      const a = m.idx.algoById.get(id)
      const status = a?.quantum ?? 'unknown'
      return <a key={id} href={href(lang, 'primitive', id)} title={`${a?.name ?? id} · ${t(quantumKeys[status])}`}
        onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
        <i style={{ background: qColor(status) }} /><span className="ellipsis">{a?.name ?? id}</span>
      </a>
    })}
    {algos.length > n && <span className="muted small">+{algos.length - n}</span>}
  </div>
}

interface RankRow { l: Library; i: number; n: number; direct: number; deeper: number; alone: number }

function Ranking({ m }: { m: Model }) {
  const { t, lang, num } = useT()
  const mode = useStore(s => s.mode)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<SortState>({ key: 'n', desc: true })
  const algoLinks = useAlgoLinks(m)
  const all = useMemo(() => {
    const out: RankRow[] = []
    for (const l of m.libById.values()) {
      const i = m.ix.pkgId.get(l.id)
      const users = i == null ? undefined : m.ix.users.get(i)
      if (i == null || !users?.size) continue
      const kinds = [...users.values()]
      out.push({ l, i, n: users.size, direct: kinds.filter(k => k === 0).length, deeper: kinds.filter(k => k >= 2).length,
        alone: new Set((m.ix.alone.get(i) ?? []).map(a => a.project)).size })
    }
    return out
  }, [m])
  const needle = q.trim().toLowerCase()
  const rows = all.filter(r => libraryMatches(r.l, needle, m.idx.algoById))
  const max = Math.max(1, ...all.map(r => r.n))
  const cols: Column<RankRow>[] = [
    { key: 'name', header: t('kind.library'), width: 'minmax(230px, 1.3fr)', sort: r => pkgName(r.l.id),
      render: r => <div title={r.l.id}>
        <div className="cat-name"><span className="mono cell-strong ellipsis">{pkgName(r.l.id)}</span><span className="cat-eco">{r.l.eco}</span></div>
        {mode === 'expert' && <span className="cat-sub mono ellipsis">{r.l.id}</span>}
      </div> },
    { key: 'n', header: t('bld.col.projects'), width: '150px', align: 'right', sort: r => r.n,
      render: r => <MiniBar value={r.n} max={max} color="var(--ev-dep)" width={60} /> },
    { key: 'direct', header: t('bld.kind.direct'), width: '96px', align: 'right', sort: r => r.direct, render: r => <span className="num">{num(r.direct)}</span> },
    { key: 'deeper', header: t('bld.col.deeper'), width: '130px', align: 'right', sort: r => r.deeper, render: r => <span className="num muted">{num(r.deeper)}</span> },
    { key: 'alone', header: t('bld.col.alone'), width: '190px', sort: r => r.alone, render: r => <SinglePointTag count={r.alone} /> },
    { key: 'algos', header: t('cat.implements'), width: 'minmax(260px, 1.2fr)', sort: r => r.l.algos.length, render: r => algoLinks(r.l.algos) },
  ]
  return <>
    <p className="bld-lede">{t('bld.impact.lede')} <Term id="blast-radius" /> · <Term id="transitive-dependency" /></p>
    <div className="toolbar-row">
      <CatalogSearch label={t('cat.libSearch')} query={q} onChange={setQ} />
      <ExportButton view="blast-radius" releaseDate={m.idx.summary.generated_at.slice(0, 10)} count={rows.length}
        head={[t('csv.libId'), t('csv.library'), t('csv.eco'), t('bld.col.projects'), t('bld.kind.direct'), t('bld.col.deeper'), t('bld.col.alone')]}
        rows={() => sortRows(rows, cols, sort).map(r => [r.l.id, pkgName(r.l.id), r.l.eco, r.n, r.direct, r.deeper, r.alone])} />
    </div>
    <DataTable testid="bld-impact-table" rows={rows} columns={cols} rowKey={r => r.l.id} sort={sort} onSort={setSort}
      onRow={r => navigate(href(lang, 'builders', '', { tab: 'impact', lib: r.l.id }))} rowHeight={mode === 'expert' ? 58 : 48} maxHeight={680} minWidth={980} />
    {!rows.length && <p className="muted">{t('common.noResults')}</p>}
  </>
}

interface UserRow { pid: string; p: number; name: string; category: string; kind: Kind; alone: AloneRow[]; grade: string; versions: string }

function LibraryImpact({ m, id }: { m: Model; id: string }) {
  const { t, lang, num, category } = useT()
  const mode = useStore(s => s.mode)
  const l = m.libById.get(id)!
  const i = m.ix.pkgId.get(id)
  const b = useMemo(() => i == null ? null : blast(m.ix, i, m.isCrypto), [m, i])
  const chains = useMemo(() => i == null ? null : chainCache(m.ix, i), [m, i])
  const algoLinks = useAlgoLinks(m)
  const back = <a className="bld-back" href={href(lang, 'builders', '', { tab: 'impact' })}>← {t('bld.allLibs')}</a>
  const head = <header className="bld-lib-head">
    <div>
      <h2><span className="mono">{pkgName(id)}</span> <span className="cat-eco">{l.eco}</span></h2>
      {mode === 'expert' && <span className="cat-sub mono">{id}</span>}
    </div>
    <div className="head-actions">
      <a className="btn" href={href(lang, 'library', id)}><Icon name="libraries" />{t('bld.libPage')}</a>
      <a className="btn" href={href(lang, 'atlas', '', { focus: `library:${id}` })}><Icon name="atlas" />{t('p.inAtlas')}</a>
    </div>
  </header>
  if (!b || !b.users.length || !chains || i == null) {
    return <>{back}{head}
      <Notice>{t('bld.noUsers', { n: num(l.nonprod.length) })} <a href={href(lang, 'library', id)}>{t('bld.libPage')} →</a></Notice>
    </>
  }
  const rows: UserRow[] = b.users.map(u => {
    const pid = m.ix.d.projects[u.project]
    const p = m.idx.projectById.get(pid)
    return { pid, p: u.project, name: p?.name ?? pid, category: p?.category ?? 'Other', kind: u.kind, alone: u.alone,
      grade: m.idx.scores.get(pid)?.grade ?? '?', versions: m.versions?.[id]?.[pid]?.v.join(', ') ?? '' }
  }).sort((a, z) => Number(!!z.alone.length) - Number(!!a.alone.length) || a.kind - z.kind || a.name.localeCompare(z.name))
  const aloneN = rows.filter(r => r.alone.length).length
  const fns = uniq(rows.flatMap(r => r.alone.map(a => a.cls)).filter(Boolean) as string[])
  const cats = m.idx.categories.map((c, k) => ({ key: c, label: category(c), value: rows.filter(r => r.category === c).length, color: CATEGORY_COLOR[k % CATEGORY_COLOR.length] }))
    .filter(s => s.value)
  const grades = [...GRADES, '?'].map(g => ({ key: g, label: g === '?' ? t('bld.ungraded') : g, value: rows.filter(r => r.grade === g).length,
    color: g === '?' ? 'var(--line-strong)' : `var(--grade-${g})` })).filter(s => s.value)
  const kindLabel = (k: Kind) => mode === 'expert' ? `${t(kindKey(k))} · ${KIND_RAW[k]}` : t(kindKey(k))
  const aloneText = (a: AloneRow[]) => a.map(x => [x.cls && t(`fn.${x.cls}`), x.zone && t(`purpose.${x.zone}`)].filter(Boolean).join(' · ')).join('; ')
  const chainText = (p: number) => chains(p).paths[0]?.map(x => pkgName(m.ix.d.pkgs[x])).join(' > ') ?? ''
  const cols: Column<UserRow>[] = [
    { key: 'name', header: t('kind.project'), width: 'minmax(190px, 1.1fr)', sort: r => r.name,
      render: r => <a href={href(lang, 'project', r.pid)} className="cell-strong" onClick={e => e.stopPropagation()}><ProjectName id={r.pid} name={r.name} size={16} /></a> },
    { key: 'cat', header: t('tbl.category'), width: '120px', sort: r => r.category, render: r => <span className="muted">{category(r.category)}</span> },
    { key: 'grade', header: t('tbl.grade'), width: '84px', sort: r => r.grade,
      render: r => <GradeBadge grade={r.grade === '?' ? null : r.grade as never} size="sm" /> },
    { key: 'kind', header: t('bld.col.use'), width: mode === 'expert' ? '190px' : '110px', sort: r => r.kind,
      render: r => <span className="bld-kind"><i style={{ background: KIND_COLOR[r.kind] }} />{kindLabel(r.kind)}</span> },
    { key: 'alone', header: t('bld.col.alone'), width: '220px', sort: r => r.alone.length ? 1 : 0,
      render: r => r.alone.length ? <span className="bld-alone" title={aloneText(r.alone)}><RiskTag kind="single_point" label={t('bld.aloneTag')} /><span className="muted small ellipsis">{aloneText(r.alone)}</span></span>
        : <span className="faint">—</span> },
    { key: 'chain', header: t('bld.col.chain'), width: 'minmax(300px, 2fr)', render: r => <ChainCell m={m} chains={chains(r.p)} current={id} alsoVia={r.kind === 0} /> },
    { key: 'versions', header: t('cat.version'), width: '120px', sort: r => r.versions,
      render: r => <span className="mono small muted ellipsis" title={r.versions}>{m.versionsFailed ? '—' : r.versions || '—'}</span> },
  ]
  const viaCols: Column<(typeof b.via)[number]>[] = [
    { key: 'pkg', header: t('bld.col.carrier'), width: 'minmax(220px, 1fr)', sort: v => pkgName(m.ix.d.pkgs[v.pkg]),
      render: v => <PkgCell m={m} i={v.pkg} /> },
    { key: 'type', header: t('bld.col.type'), width: '150px', sort: v => Number(v.crypto), render: v => <span className="muted">{t(v.crypto ? 'kind.library' : 'bld.general')}</span> },
    { key: 'n', header: t('bld.col.reached'), width: '110px', align: 'right', sort: v => v.projects, render: v => <span className="num">{num(v.projects)}</span> },
  ]
  const upCols: Column<(typeof b.upstream)[number]>[] = [
    { key: 'pkg', header: t('kind.library'), width: 'minmax(200px, 1fr)', sort: v => pkgName(m.ix.d.pkgs[v.pkg]), render: v => <PkgCell m={m} i={v.pkg} /> },
    { key: 'n', header: t('bld.col.reached'), width: '110px', align: 'right', sort: v => v.projects, render: v => <span className="num">{num(v.projects)}</span> },
  ]
  return <>
    {back}
    {head}
    {m.versionsFailed && <Notice>{t('cat.partial')}</Notice>}
    <Panel testid="bld-facts">
      <KV cols={2} items={[
        { k: t('bld.col.projects'), v: <span className="num cell-strong">{num(rows.length)}</span> },
        { k: t('bld.fact.alone'), v: <span><span className="num">{num(aloneN)}</span>{fns.length > 0 && <span className="muted"> · {fns.map(f => t(`fn.${f}`)).join(' · ')}</span>}</span> },
        { k: t('bld.fact.kinds'), wide: true, v: <ShareBar segments={b.byKind.map((v, k) => ({ key: String(k), label: t(kindKey(k as Kind)), value: v, color: KIND_COLOR[k] }))} /> },
        { k: t('bld.fact.categories'), wide: true, v: <ShareBar segments={cats} /> },
        { k: t('bld.fact.grades'), wide: true, v: <ShareBar segments={grades} /> },
        { k: t('cat.nonprodCount'), v: <span className="num">{num(l.nonprod.length)}</span> },
        { k: t('cat.implements'), v: algoLinks(l.algos, 4) },
      ]} />
    </Panel>
    <section className="section">
      <div className="bld-section-head">
        <h3 className="sub-h">{t('bld.affected')}</h3>
        <ExportButton view={`blast-radius-${pkgName(id)}`} releaseDate={m.idx.summary.generated_at.slice(0, 10)} count={rows.length}
          head={[t('csv.projectId'), t('kind.project'), t('tbl.category'), t('tbl.grade'), t('bld.col.use'), t('bld.col.alone'), t('bld.col.functions'), t('bld.col.chain'), t('cat.version')]}
          rows={() => rows.map(r => [r.pid, r.name, r.category, r.grade, KIND_RAW[r.kind], r.alone.length ? t('csv.yes') : '', aloneText(r.alone), chainText(r.p), r.versions])} />
      </div>
      <DataTable testid="bld-affected" rows={rows} columns={cols} rowKey={r => r.pid} onRow={r => navigate(href(lang, 'project', r.pid))}
        rowHeight={48} maxHeight={620} minWidth={1180} />
    </section>
    <section className="section bld-two">
      <div>
        <h3 className="sub-h">{t('bld.via')}</h3>
        {b.via.length ? <DataTable testid="bld-via" rows={b.via} columns={viaCols} rowKey={v => String(v.pkg)} maxHeight={420} minWidth={440} />
          : <p className="muted">{t('bld.noEdges', { eco: pkgEco(id) })}</p>}
        {b.via.length > 0 && <p className="muted small">{t('bld.reached.note')}</p>}
      </div>
      <div>
        <h3 className="sub-h">{t('bld.upstream')}</h3>
        {b.upstream.length ? <DataTable testid="bld-upstream" rows={b.upstream} columns={upCols} rowKey={v => String(v.pkg)} maxHeight={420} minWidth={330} />
          : <p className="muted">{t('bld.noUpstream')}</p>}
      </div>
    </section>
  </>
}

/** Package name; crypto libraries link to their blast-radius view. */
export function PkgCell({ m, i }: { m: Model; i: number }) {
  const { lang } = useT()
  const id = m.ix.d.pkgs[i]
  return <span className="cat-name" title={id}>
    {m.isCrypto(id) ? <a className="mono ellipsis" href={href(lang, 'builders', '', { tab: 'impact', lib: id })} onClick={e => e.stopPropagation()}>{pkgName(id)}</a>
      : <span className="mono ellipsis">{pkgName(id)}</span>}
    <span className="cat-eco">{pkgEco(id)}</span>
  </span>
}
