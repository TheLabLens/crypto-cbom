import { DataTable, type Column } from '../components/DataTable'
import { Bars, Loading, PageHead, Pips, Section, StatStrip, useAsync } from '../components/ui'
import { loadIndexed, type ProjectSummary } from '../data'
import { useT } from '../i18n'
import { href, navigate } from '../router'
import { useStore } from '../store'
import { palette } from '../theme'
import { categoryStats } from './Ecosystems'
import { MixBar, quantumMix } from './Projects'

export default function EcosystemPage({ id }: { id: string }) {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, category, num, pct } = useT()
  const theme = useStore((s) => s.theme)
  if (!data) return <Loading error={error} />
  const s = categoryStats(data, id)
  const pal = palette(theme)
  const cols: Column<ProjectSummary>[] = [
    { key: 'name', header: t('tbl.name'), width: 'minmax(180px, 2fr)', render: (p) => <span className="cell-strong">{p.name}</span>, sort: (p) => p.name },
    { key: 'n', header: t('tbl.primitives'), width: '100px', align: 'right', render: (p) => <span className="num">{num(p.e.length)}</span>, sort: (p) => p.e.length },
    { key: 'ev', header: t('tbl.evidence'), width: '120px', render: (p) => <Pips mask={p.e.reduce((m, [, x]) => m | x, 0)} /> },
    { key: 'q', header: t('tbl.quantum'), width: 'minmax(140px, 1fr)', render: (p) => <MixBar mix={quantumMix(data, p)} /> },
  ]
  return (
    <div className="page">
      <PageHead kicker={t('page.ecosystems')} title={category(id)} />
      <StatStrip items={[[s.projects.length, t('stat.projects')], [s.top.length, t('stat.primitives')], [s.projects.filter((p) => p.code).length, t('stat.scanned')]]} />
      <p className="muted">{t('eco.shor')}: <span className="num">{pct(s.shorShare)}</span></p>
      <div className="two-col section">
        <div>
          <h2 className="sub-h">{t('eco.top')}</h2>
          <Bars rows={s.top.slice(0, 18).map(([a, n]) => {
            const al = data.algoById.get(a)!
            return { key: a, label: al.name, value: n, color: pal.q[al.quantum], href: href(lang, 'primitive', a) }
          })} />
        </div>
        <div>
          <h2 className="sub-h">{t('page.projects')}</h2>
          <DataTable rows={s.projects} columns={cols} rowKey={(p) => p.id} onRow={(p) => navigate(href(lang, 'project', p.id))} initialSort={{ key: 'n', desc: true }} height={620} />
        </div>
      </div>
      <Section title={t('page.atlas')}>
        <a className="btn" href={href(lang, 'atlas')}>{t('hero.atlas')} <span className="arrow">→</span></a>
      </Section>
    </div>
  )
}
