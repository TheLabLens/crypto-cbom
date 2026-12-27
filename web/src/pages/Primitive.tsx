import { ProjectName } from '../components/ProjectLogo'
import { useState } from 'react'
import { DetailActions, MathTag, SinglePointTag, useCatalog } from '../components/Catalog'
import { DataTable, type Column } from '../components/DataTable'
import { ExportButton } from '../components/ExportButton'
import { KV } from '../components/KV'
import { evidenceLevel, EvidenceTicks, GradeBadge, RiskTag } from '../components/Metrics'
import { Panel } from '../components/Panel'
import { RelatedArticles } from '../components/RelatedArticles'
import { Term } from '../components/Term'
import { Loading, Notice, Section } from '../components/ui'
import { evidenceKinds, GRADES, libName, type Library } from '../data'
import { useT } from '../i18n'
import { trackFor, tracks } from '../lib/catalog'
import { hasWraps, IMPL_BUCKETS, implCounts, implSummary } from '../lib/impl'
import { replacementKeys } from '../lib/pq'
import { PROD } from '../lib/qstate'
import { href, navigate, termHref } from '../router'
import { useStore } from '../store'

export default function PrimitivePage({ id }: { id: string }) {
  const { data, libs, error, singles, versions } = useCatalog()
  const { t, lang, family, primitive, category, num } = useT()
  const mode = useStore(s => s.mode)
  const [track, setTrack] = useState('all')
  if (!data || !libs) return <Loading error={error} />
  const a = data.algoById.get(id)
  if (!a) return <Loading error={new Error(id)} />

  // Match the summary's project count: a non-production dependency alone doesn't count.
  const users = data.summary.projects.flatMap(p => {
    const m = data.masks.get(p.id)?.get(id) ?? 0
    return m & PROD ? [{ p, m, track: trackFor(p.category), score: data.scores.get(p.id) }] : []
  })
  const rows = track === 'all' ? users : users.filter(r => r.track === track)
  const impl = libs.filter(l => l.algos.includes(id))
  // Implementations per project (design-3 §7.3.1): hidden below 2 projects; the implementation figures need wraps.
  const counts = implCounts(libs, id)
  const withWraps = hasWraps(libs)
  const implView = counts.size >= 2 ? implSummary(counts) : null
  const cell = (n: number | undefined) => n == null ? <span className="faint">—</span> : <span className="num">{num(n)}</span>
  const fmtMedian = (v: number) => Number.isInteger(v) ? num(v) : v.toFixed(1)
  const userCols: Column<(typeof users)[number]>[] = [
    { key: 'name', header: t('kind.project'), width: 'minmax(158px, 2fr)', render: r => <ProjectName id={r.p.id} name={r.p.name} className="cell-strong" />, sort: r => r.p.name },
    { key: 'cat', header: t('cat.track'), width: 'minmax(148px, 1fr)', render: r => <span className="muted">{category(r.p.category)}</span>, sort: r => r.p.category },
    { key: 'grade', header: t('tbl.grade'), width: 'minmax(90px, 1fr)', render: r => <GradeBadge grade={r.score?.grade ?? null} />,
      sort: r => r.score?.grade ? GRADES.indexOf(r.score.grade) : 9 },
    { key: 'ev', header: t('tbl.evidence'), width: 'minmax(185px, 1.3fr)', render: r => <EvidenceTicks mask={r.m} scope={r.score?.scope} />, sort: r => evidenceLevel(r.m) },
    ...(implView ? [{ key: 'pk', header: t('prim.impl.packages'), width: '92px', align: 'right' as const,
      render: (r: (typeof users)[number]) => cell(counts.get(r.p.id)?.packages), sort: (r: (typeof users)[number]) => counts.get(r.p.id)?.packages ?? -1 }] : []),
    ...(implView && withWraps ? [{ key: 'im', header: <span title={t('prim.impl.tip')}>{t('prim.impl.impl')}</span>, width: '176px', align: 'right' as const,
      render: (r: (typeof users)[number]) => cell(counts.get(r.p.id)?.impl), sort: (r: (typeof users)[number]) => counts.get(r.p.id)?.impl ?? -1 }] : []),
  ]
  const libCols: Column<Library>[] = [
    { key: 'name', header: t('cat.libName'), width: 'minmax(195px, 2fr)', render: l => <span className="cell-strong mono ellipsis" title={l.id}>{libName(l.id)}</span>, sort: l => libName(l.id) },
    { key: 'eco', header: t('tbl.eco'), width: 'minmax(125px, 1fr)', render: l => <span className="cat-eco">{l.eco}</span>, sort: l => l.eco },
    { key: 'n', header: t('cat.prodCount'), width: 'minmax(140px, 1fr)', align: 'right', render: l => <span className="num">{num(l.projects.length)}</span>, sort: l => l.projects.length },
    { key: 'alone', header: t('cat.singleCol'), width: 'minmax(205px, 1.3fr)', render: l => <SinglePointTag count={singles.get(l.id)?.size ?? 0} />, sort: l => singles.get(l.id)?.size ?? 0 },
  ]
  const repl = replacementKeys(a)
  const risks = a.risk.flatMap(tag => {
    const label = t(`risk.${tag}`)
    if (label !== `risk.${tag}`) return [label]
    return mode === 'expert' ? [tag] : []
  })
  return (
    <div className="page catalog">
      <a className="cat-back" href={href(lang, 'primitives')}>← {t('cat.backAlgo')}</a>
      <Panel className="cat-summary">
        <div className="cat-line"><span className="cat-eco">{family(a.family)}</span>{primitive(a.primitive)}</div>
        <div className="cat-head"><h1>{a.name}</h1><DetailActions kind="primitive" id={id} hasUsers={users.length > 0} /></div>
        <div className="cat-line" data-testid="quantum-status">
          <RiskTag kind={a.quantum} /><span>{t('cat.math')}</span><MathTag algo={a} />
        </div>
        <p className="muted small">{t(`qx.${a.quantum}`)}</p>
        <KV cols={2} items={[
          { k: t('cat.assumption'), v: <span lang="en">{a.assumption || '—'}</span> },
          { k: t('a.params'), v: <span className="mono">{a.params || '—'}</span> },
          { k: t('cat.reference'), v: a.ref ? <a href={a.ref} target="_blank" rel="noopener noreferrer">{a.ref}</a> : '—' },
          ...(risks.length ? [{ k: t('prim.risk'), v: risks.join(' · ') }] : []),
        ]} />
        {!!repl.length && <aside className="cat-migration" data-testid="replacement">
          <h3>{t('cat.migration')}</h3>
          {repl.map(k => <p key={k}>{t(k)}</p>)}
          <a className="cat-link" href={termHref(lang, 'pqc')}>PQC · {t('page.glossary')} →</a>
        </aside>}
      </Panel>
      <RelatedArticles refs={['primitive:' + id]} />
      <Section title={<><span className="cat-index">01</span>{t('cat.users')}</>}
        aside={<ExportButton view={`primitive-${a.id}`} releaseDate={data.summary.generated_at.slice(0, 10)} count={rows.length}
          head={[...['projectId', 'project', 'type', 'grade', 'evidence'].map(k => t(`csv.${k}`)), 'packages', 'implementations']}
          rows={() => rows.map(r => [r.p.id, r.p.name, category(r.p.category), r.score?.grade, evidenceKinds(r.m).map(k => t(`ev.${k}`)).join('; '),
            counts.get(r.p.id)?.packages, withWraps ? counts.get(r.p.id)?.impl : undefined])} />}>
        <div className="cat-tracks" role="group" aria-label={t('cat.track')}>
          {['all', ...tracks].map(key => {
            const n = key === 'all' ? users.length : users.filter(r => r.track === key).length
            return <button key={key} className="section-chip" aria-pressed={key === track} onClick={() => setTrack(key)} disabled={!n}>
              {key === 'all' ? t('filter.all') : key === 'L1' || key === 'L2' || key === 'ZK' ? key : category(key)} <span className="num">{num(n)}</span>
            </button>
          })}
        </div>
        {rows.length ? <DataTable testid="users-table" rows={rows} columns={userCols} rowKey={r => r.p.id} onRow={r => navigate(href(lang, 'project', r.p.id))}
          initialSort={{ key: 'ev', desc: true }} maxHeight={480} minWidth={implView ? 849 : 581} /> : <p className="muted">{t('a.none')}</p>}
      </Section>
      {implView && <Section title={t('prim.impl.title')} testid="impl-section">
        <p data-testid="impl-sentence">{t(withWraps ? 'prim.impl.sentence' : 'prim.impl.sentence.pk', {
          n: num(implView.projects), mp: fmtMedian(implView.median.packages), mi: fmtMedian(implView.median.impl),
          top: implView.top ? data.projectById.get(implView.top.id)?.name ?? implView.top.id : '—',
          tp: num(implView.top?.packages ?? 0), ti: num(implView.top?.impl ?? 0) })}</p>
        <div className="table-scroll">
          <table className="table impl-table" data-testid="impl-table">
            <thead><tr><th>{t('prim.impl.per')}</th>{IMPL_BUCKETS.map(b => <th key={b.key} className="r">{b.key}</th>)}<th className="r">{t('prim.impl.median')}</th><th className="r">{t('prim.impl.max')}</th></tr></thead>
            <tbody>
              <tr><td>{t('prim.impl.packages')}</td>{implView.rows.packages.map((v, i) => <td key={i} className="r num">{num(v)}</td>)}
                <td className="r num">{fmtMedian(implView.median.packages)}</td><td className="r num">{num(implView.max.packages)}</td></tr>
              {withWraps && <tr><td>{t('prim.impl.impl')}</td>{implView.rows.impl.map((v, i) => <td key={i} className="r num">{num(v)}</td>)}
                <td className="r num">{fmtMedian(implView.median.impl)}</td><td className="r num">{num(implView.max.impl)}</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="muted small">{t('prim.impl.note')} <Term id="wrapper-package" /></p>
      </Section>}
      <Section title={<><span className="cat-index">02</span>{t('cat.libs')}</>}>
        {versions.error && <Notice>{t('cat.partial')}</Notice>}
        {impl.length ? <DataTable testid="library-table" rows={impl} columns={libCols} rowKey={l => l.id} onRow={l => navigate(href(lang, 'library', l.id))}
          initialSort={{ key: 'n', desc: true }} maxHeight={480} minWidth={665} /> : <p className="muted">{t('cat.noLibs')}</p>}
      </Section>
    </div>
  )
}
