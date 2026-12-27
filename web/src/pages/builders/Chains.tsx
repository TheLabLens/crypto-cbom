import { useMemo, useState } from 'react'
import { DataTable, type Column } from '../../components/DataTable'
import { Segmented } from '../../components/kit'
import { RiskTag } from '../../components/Metrics'
import { Panel } from '../../components/Panel'
import { ProjectPicker } from '../../components/ProjectPicker'
import { ProjectName } from '../../components/ProjectLogo'
import { Term } from '../../components/Term'
import { Notice } from '../../components/ui'
import { MiniBar } from '../../components/viz'
import { useT } from '../../i18n'
import { carriers, chainsTo, pkgName, type Kind } from '../../lib/deps'
import { href, navigate } from '../../router'
import { useStore } from '../../store'
import { ChainCell } from './ChainPath'
import { PkgCell } from './Impact'
import { KIND_COLOR, KIND_RAW, kindKey, type Model } from './model'

type Carrier = ReturnType<typeof carriers>[number]
type Filter = 'general' | 'crypto' | 'all'

export function Chains({ m, project }: { m: Model; project: string | null }) {
  const { t, lang, num } = useT()
  const [filter, setFilter] = useState<Filter>('general')
  const [selected, setSelected] = useState<number | null>(null)
  const all = useMemo(() => carriers(m.ix, m.isCrypto), [m])
  const rows = all.filter(c => filter === 'all' || (filter === 'crypto') === c.crypto)
  const max = Math.max(1, ...rows.map(c => c.projects))
  const cols: Column<Carrier>[] = [
    { key: 'pkg', header: t('bld.col.carrier'), width: 'minmax(220px, 1.2fr)', sort: c => pkgName(m.ix.d.pkgs[c.pkg]), render: c => <PkgCell m={m} i={c.pkg} /> },
    { key: 'type', header: t('bld.col.type'), width: '150px', sort: c => Number(c.crypto), render: c => <span className="muted">{t(c.crypto ? 'kind.library' : 'bld.general')}</span> },
    { key: 'n', header: t('bld.col.reached'), width: '150px', align: 'right', sort: c => c.projects, render: c => <MiniBar value={c.projects} max={max} color="var(--ev-path)" width={60} /> },
    { key: 'libs', header: t('bld.col.pulls'), width: 'minmax(260px, 1.4fr)', sort: c => c.libs.length,
      render: c => <span className="bld-libs"><span className="num cell-strong">{num(c.libs.length)}</span>
        {c.libs.slice(0, 3).map(l => <span key={l.pkg} className="mono muted">{pkgName(m.ix.d.pkgs[l.pkg])}</span>)}
        {c.libs.length > 3 && <span className="faint">+{c.libs.length - 3}</span>}</span> },
  ]
  const sel = selected == null ? undefined : all.find(c => c.pkg === selected)
  const childCols: Column<Carrier['libs'][number]>[] = [
    { key: 'pkg', header: t('kind.library'), width: 'minmax(220px, 1fr)', sort: l => pkgName(m.ix.d.pkgs[l.pkg]), render: l => <PkgCell m={m} i={l.pkg} /> },
    { key: 'n', header: t('bld.col.reached'), width: '120px', align: 'right', sort: l => l.projects, render: l => <span className="num">{num(l.projects)}</span> },
  ]
  return <>
    <Panel title={t('bld.carriers')} count={num(rows.length)} lede={<>{t('bld.carriers.lede')} <Term id="carrier-package" /> {t('bld.reached.note')}</>}
      actions={<Segmented label={t('bld.col.type')} value={filter} onChange={v => { setFilter(v); setSelected(null) }}
        options={[{ value: 'general', label: t('bld.general') }, { value: 'crypto', label: t('kind.library') }, { value: 'all', label: t('filter.all') }]} />}>
      <DataTable testid="bld-carriers" rows={rows} columns={cols} rowKey={c => String(c.pkg)} initialSort={{ key: 'n', desc: true }}
        selected={sel ? String(sel.pkg) : undefined} onSelect={c => setSelected(c.pkg)} rowHeight={48} maxHeight={520} minWidth={820} />
      <div className="bld-selected" aria-live="polite">
        {sel ? <>
          <h4>{t('bld.carrier.pulls', { pkg: pkgName(m.ix.d.pkgs[sel.pkg]), n: num(sel.projects) })}</h4>
          {sel.libs.length ? <DataTable testid="bld-carrier-libs" rows={sel.libs} columns={childCols} rowKey={l => String(l.pkg)}
            onRow={l => navigate(href(lang, 'builders', '', { tab: 'impact', lib: m.ix.d.pkgs[l.pkg] }))} maxHeight={360} minWidth={340} />
            : <p className="muted">{t('bld.carrier.none')}</p>}
        </> : <p className="muted">{t('bld.carrier.hint')}</p>}
      </div>
    </Panel>
    <ProjectChains m={m} project={project} />
  </>
}

interface Row { lib: number; id: string; kind: Kind; alone: boolean; algos: string[] }

function ProjectChains({ m, project }: { m: Model; project: string | null }) {
  const { t, lang } = useT()
  const mode = useStore(s => s.mode)
  const p = project == null ? undefined : m.ix.projId.get(project)
  const rows = useMemo<Row[]>(() => {
    if (p == null) return []
    const aloneLibs = new Set((m.ix.aloneByProject.get(p) ?? []).map(a => a.lib))
    const out: Row[] = []
    for (const [lib, users] of m.ix.users) {
      const kind = users.get(p)
      if (kind == null) continue
      const id = m.ix.d.pkgs[lib]
      out.push({ lib, id, kind, alone: aloneLibs.has(lib), algos: m.libById.get(id)?.algos ?? [] })
    }
    return out.sort((a, b) => Number(b.alone) - Number(a.alone) || a.kind - b.kind || pkgName(a.id).localeCompare(pkgName(b.id)))
  }, [m, p])
  const cache = useMemo(() => new Map<number, ReturnType<typeof chainsTo>>(), [p])
  const chains = (lib: number) => {
    let c = cache.get(lib)
    if (!c) cache.set(lib, c = chainsTo(m.ix, lib, p!))
    return c
  }
  const name = project ? m.idx.projectById.get(project)?.name ?? project : ''
  const cols: Column<Row>[] = [
    { key: 'lib', header: t('kind.library'), width: 'minmax(200px, 1fr)', sort: r => pkgName(r.id), render: r => <PkgCell m={m} i={r.lib} /> },
    { key: 'kind', header: t('bld.col.use'), width: mode === 'expert' ? '190px' : '110px', sort: r => r.kind,
      render: r => <span className="bld-kind"><i style={{ background: KIND_COLOR[r.kind] }} />{t(kindKey(r.kind))}{mode === 'expert' && ` · ${KIND_RAW[r.kind]}`}</span> },
    { key: 'alone', header: t('bld.col.alone'), width: '120px', sort: r => Number(r.alone),
      render: r => r.alone ? <RiskTag kind="single_point" label={t('bld.aloneTag')} /> : <span className="faint">—</span> },
    { key: 'chain', header: t('bld.col.chain'), width: 'minmax(320px, 2fr)', render: r => <ChainCell m={m} chains={chains(r.lib)} current={r.id} alsoVia={r.kind === 0} /> },
    { key: 'algos', header: t('tbl.primitives'), width: 'minmax(160px, 0.8fr)', sort: r => r.algos.length,
      render: r => <span className="muted small ellipsis" title={r.algos.join(', ')}>{r.algos.slice(0, 3).map(a => m.idx.algoById.get(a)?.name ?? a).join(' · ')}</span> },
  ]
  return (
    <Panel title={t('bld.byProject')} lede={t('bld.byProject.lede')} className="bld-project"
      actions={<ProjectPicker idx={m.idx} label={project ? t('bld.pickOther') : t('bld.pick')}
        onPick={id => navigate(href(lang, 'builders', '', { tab: 'chains', project: id }), true)} />}>
      {project == null ? <p className="muted">{t('bld.pickHint')}</p>
        : <>
          <h4 className="bld-project-name"><a href={href(lang, 'project', project)}><ProjectName id={project} name={name} size={16} /></a></h4>
          {rows.length ? <DataTable testid="bld-project-chains" rows={rows} columns={cols} rowKey={r => r.id} rowHeight={48} maxHeight={560} minWidth={1000} />
            : <Notice>{t('bld.noLibs')}</Notice>}
        </>}
    </Panel>
  )
}
