import { ProjectName } from '../components/ProjectLogo'
import { useRef, useState } from 'react'
import { DetailActions, MathTag, useCatalog } from '../components/Catalog'
import { CopyButton } from '../components/CopyButton'
import { DataTable, type Column } from '../components/DataTable'
import { ExportButton } from '../components/ExportButton'
import { Icon } from '../components/Icons'
import { Select, Switch } from '../components/kit'
import { GradeBadge, RiskTag } from '../components/Metrics'
import { Panel } from '../components/Panel'
import { RelatedArticles } from '../components/RelatedArticles'
import { Loading, Notice, Section } from '../components/ui'
import { GRADES, libName, type Algorithm } from '../data'
import { useT } from '../i18n'
import { slug } from '../lib/csv'
import { majors } from '../lib/versions'
import { href, navigate } from '../router'

export default function LibraryPage({ id }: { id: string }) {
  const { data, libs, error, versions, singles } = useCatalog()
  const { t, lang, category, family, num } = useT()
  const [onlyAlone, setOnlyAlone] = useState(false)
  const [track, setTrack] = useState('all')
  const purl = useRef<HTMLElement>(null)
  if (!libs || !data) return <Loading error={error} />
  const l = libs.find(x => x.id === id)
  if (!l) return <Loading error={new Error(id)} />

  const alone = singles.get(id)
  const algorithms = l.algos.flatMap(a => data.algoById.get(a) ?? [])
  const prod = new Set(l.projects)
  const deps = [...new Set([...l.projects, ...l.nonprod])].map(pid => {
    const project = data.projectById.get(pid)
    const v = versions.data?.[id]?.[pid]?.v ?? []
    return { id: pid, name: project?.name ?? pid, category: project?.category ?? 'Other', score: data.scores.get(pid),
      production: prod.has(pid), alone: !!alone?.has(pid), versions: versions.data?.[id]?.[pid]?.v.join(', '), majors: majors(v) }
  })
  // Major versions per production project (design-3 §7.3.2); hidden when versions failed or nobody has 2+.
  const multi = (k: number) => deps.filter(r => r.production && r.majors.length >= k).length
  const multi2 = versions.data ? multi(2) : 0, multi3 = versions.data ? multi(3) : 0
  const rows = deps.filter(r => (!onlyAlone || r.alone) && (track === 'all' || track === r.category))
  const tracks = [...new Set(deps.map(r => r.category))]
  const algoCols: Column<Algorithm>[] = [
    { key: 'name', header: t('cat.algoName'), width: 'minmax(190px, 2fr)', render: a => <span className="cell-strong ellipsis" title={a.name}>{a.name}</span>, sort: a => a.name },
    { key: 'family', header: t('tbl.family'), width: 'minmax(140px, 1fr)', render: a => family(a.family), sort: a => a.family },
    { key: 'q', header: t('cat.quantum'), width: 'minmax(160px, 1fr)', render: a => <RiskTag kind={a.quantum} />, sort: a => a.quantum },
    { key: 'ai', header: t('cat.math'), width: 'minmax(180px, 1fr)', render: a => <MathTag algo={a} />, sort: a => a.ai_math_status ?? '' },
  ]
  const cols: Column<(typeof deps)[number]>[] = [
    { key: 'name', header: t('kind.project'), width: 'minmax(165px, 1.5fr)', render: r => <ProjectName id={r.id} name={r.name} className="cell-strong" />, sort: r => r.name.toLowerCase() },
    { key: 'cat', header: t('cat.track'), width: '158px', render: r => <span className="muted">{category(r.category)}</span>, sort: r => r.category },
    { key: 'grade', header: t('tbl.grade'), width: '84px', render: r => <GradeBadge grade={r.score?.grade ?? null} />,
      sort: r => r.score?.grade ? GRADES.indexOf(r.score.grade) : 9 },
    { key: 'v', header: t('cat.version'), width: 'minmax(180px, 2fr)', render: r => <span className="mono small ellipsis" title={r.versions}>
      {r.versions || (versions.data || versions.error || !r.production ? '—' : '…')}</span> },
    ...(versions.data ? [{ key: 'majors', header: t('lib.majors'), width: '110px',
      render: (r: (typeof deps)[number]) => <span className="mono small">{r.majors.length ? r.majors.join(' · ') : '—'}</span>,
      sort: (r: (typeof deps)[number]) => r.majors.length * 1000 + Math.max(0, ...r.majors.map(Number)) }] : []),
    { key: 'alone', header: t('cat.singleCol'), width: '140px', render: r => r.alone ? <RiskTag kind="single_point" label={t('cat.flag')} /> : <span className="faint">—</span>, sort: r => Number(r.alone) },
    { key: 'prod', header: t('cat.usage'), width: '145px', render: r => <span className={r.production ? 'muted' : 'faint'}>{t(r.production ? 'lib.col.production' : 'cat.nonprod')}</span>, sort: r => Number(r.production) },
  ]
  // GitHub Go modules encode the upstream owner and repository directly.
  const upstream = l.eco === 'golang' && libName(id).match(/^github\.com\/[\w.-]+\/[\w.-]+/)
  const repo = l.repo || (upstream ? `https://${upstream[0]}` : null)
  return (
    <div className="page catalog">
      <a className="cat-back" href={href(lang, 'libraries')}>← {t('cat.backLib')}</a>
      <Panel className="cat-summary">
        <div className="cat-detail">
          <div>
            <div className="cat-line"><span className="cat-eco">{l.eco}</span>
              {repo && <a className="cat-link" href={repo} target="_blank" rel="noopener noreferrer">{t('cat.upstream')} <Icon name="external" /></a>}
            </div>
            <h1>{libName(id)}</h1>
            <div className="cat-line"><code ref={purl}>{id}</code><CopyButton text={id} selectTarget={() => purl.current} /></div>
            <DetailActions kind="library" id={id} hasUsers={deps.length > 0} />
          </div>
          <dl className="cat-stats">
            <div><dt>{t('cat.prodStat')}</dt><dd>{num(prod.size)}</dd></div>
            <div><dt>{t('cat.aloneStat')}</dt><dd>{num(alone?.size ?? (versions.data ? 0 : null))}</dd></div>
            <div><dt>{t('cat.algoStat')}</dt><dd>{num(algorithms.length)}</dd></div>
            {multi2 > 0 && <div data-testid="majors-stat"><dt>{t('lib.majors.stat')}</dt><dd>{num(multi2)}
              {multi3 > 0 && <span className="cat-stat-sub"> · 3+: {num(multi3)}</span>}</dd></div>}
          </dl>
        </div>
      </Panel>
      <RelatedArticles refs={['library:' + id]} />
      {versions.error && <Notice>{t('cat.partial')}</Notice>}
      <Section title={<><span className="cat-index">01</span>{t('cat.implements')}</>}>
        <DataTable testid="implemented-table" rows={algorithms} columns={algoCols} rowKey={a => a.id}
          onRow={a => navigate(href(lang, 'primitive', a.id))} maxHeight={370} minWidth={670} />
      </Section>
      <Section title={<><span className="cat-index">02</span>{t('cat.deps')}</>} lede={t('cat.depHint')}>
        <div className="toolbar-row">
          <Select label={t('cat.track')} value={track} onChange={setTrack} options={[{ value: 'all', label: t('filter.all') }, ...tracks.map(value => ({ value, label: category(value) }))]} />
          <Switch checked={onlyAlone} onChange={setOnlyAlone} label={t('cat.onlyAlone')} />
          <ExportButton view={`library-${slug(l.eco)}-${slug(l.name)}`} releaseDate={data.summary.generated_at.slice(0, 10)} count={rows.length}
            head={[...['projectId', 'project', 'type', 'grade', 'alone', 'versions', 'production'].map(k => t(`csv.${k}`)), 'majors']}
            rows={() => rows.map(r => [r.id, r.name, category(r.category), r.score?.grade, r.alone ? t('csv.yes') : versions.data ? t('csv.no') : null, r.versions, t(r.production ? 'csv.yes' : 'csv.no'), r.majors.join(' ')])} />
        </div>
        <DataTable testid="dependents-table" rows={rows} columns={cols} rowKey={r => r.id} onRow={r => navigate(href(lang, 'project', r.id))}
          initialSort={{ key: 'alone', desc: true }} maxHeight={520} minWidth={versions.data ? 982 : 872} />
        {!rows.length && <p className="muted">{t('common.noResults')}</p>}
      </Section>
    </div>
  )
}
