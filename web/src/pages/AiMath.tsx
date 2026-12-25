import { ProjectName } from '../components/ProjectLogo'
import { useMemo } from 'react'
import { Chart } from '../components/Chart'
import { DataTable, type Column } from '../components/DataTable'
import { Bars, Loading, PageHead, Section, StatStrip, useAsync } from '../components/ui'
import { Panel } from '../components/Panel'
import { EV, loadIndexed, type AiMathStatus, type Algorithm } from '../data'
import { useT } from '../i18n'
import { href, navigate } from '../router'
import { useStore } from '../store'
import { palette, type Palette } from '../theme'
import { MathResearch } from './MathResearch'

const production = EV.dep | EV.path | EV.source | EV.onchain
const colors = {
  parameter_sensitive: 'vulnerable_shor', exploratory_watch: 'vulnerable_grover',
  conservative_baseline: 'quantum_safe', unassessed: 'unknown',
} as const
const statuses = Object.keys(colors) as AiMathStatus[]
const topics = ['lattice_ml', 'algebraic_solver', 'pairing_nfs', 'zk_arithmetization']

export default function AiMathPage() {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, num, category } = useT()
  const theme = useStore((s) => s.theme)
  const view = useMemo(() => {
    if (!data) return null
    const byCategory = new Map(data.categories.map((c) => [c, { parameter_sensitive: 0, exploratory_watch: 0, conservative_baseline: 0, unassessed: 0 }]))
    const counts = new Map<string, number>()
    const rows = data.summary.projects.map((p) => {
      const primitives: Algorithm[] = []
      let sensitive = 0
      for (const [index, mask] of p.e) {
        if (!(mask & production)) continue
        const a = data.summary.algorithms[index]
        const status = a.ai_math_status ?? 'unassessed'
        byCategory.get(p.category)![status]++
        if (status !== 'parameter_sensitive' && status !== 'exploratory_watch') continue
        primitives.push(a)
        counts.set(a.id, (counts.get(a.id) ?? 0) + 1)
        if (status === 'parameter_sensitive') sensitive++
      }
      return { p, primitives, sensitive, watch: primitives.length - sensitive }
    }).filter((r) => r.primitives.length > 0)
    const ranked = data.summary.algorithms.filter((a) => counts.has(a.id))
      .sort((a, b) => counts.get(b.id)! - counts.get(a.id)! || a.id.localeCompare(b.id))
    return { rows, byCategory, counts, ranked }
  }, [data])
  if (!data || !view) return <Loading error={error} />
  const pal = palette(theme)
  const option = (p: Palette) => ({
    grid: { left: 110, right: 20, top: 52, bottom: 30 },
    legend: { type: 'scroll', textStyle: { color: p.text2 }, icon: 'roundRect' },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: { type: 'value', minInterval: 1, axisLabel: { color: p.text3 }, splitLine: { lineStyle: { color: p.line } } },
    yAxis: { type: 'category', data: data.categories.map(category), axisLabel: { color: p.text2 } },
    series: statuses.map((s) => ({ name: t('ai.' + s), type: 'bar', stack: 'ai', barWidth: 16,
      itemStyle: { color: p.q[colors[s]], borderRadius: 2 }, data: data.categories.map((c) => view.byCategory.get(c)![s]) })),
  })
  const columns: Column<(typeof view.rows)[number]>[] = [
    { key: 'name', header: t('tbl.name'), width: 'minmax(160px, 1.5fr)', render: (r) => <strong><ProjectName id={r.p.id} name={r.p.name} /></strong>, sort: (r) => r.p.name },
    { key: 'category', header: t('tbl.category'), width: '120px', render: (r) => category(r.p.category), sort: (r) => category(r.p.category) },
    { key: 'sensitive', header: t('ai.parameter_sensitive'), width: '120px', align: 'right', render: (r) => <span className="num">{num(r.sensitive)}</span>, sort: (r) => r.sensitive },
    { key: 'watch', header: t('ai.exploratory_watch'), width: '120px', align: 'right', render: (r) => <span className="num">{num(r.watch)}</span>, sort: (r) => r.watch },
    { key: 'list', header: t('tbl.primitives'), width: 'minmax(200px, 3fr)', render: (r) => <span className="muted small ellipsis">{r.primitives.map((a) => a.name).join(', ')}</span> },
  ]
  return <div className="page">
    <PageHead kicker={t('nav.risk')} title={t('page.ai-math')} lede={t('ai.lede')}>
      <a className="btn primary" href={href(lang, 'atlas', '', { lens: 'ai_math_watch' })}>{t('ai.atlas')} →</a>
    </PageHead>
    <StatStrip items={[[view.rows.length, t('ai.stat.watched', { total: num(data.summary.projects.length) })],
      [view.ranked.filter((a) => a.ai_math_status === 'parameter_sensitive').length, t('ai.stat.sensitive')],
      [view.ranked.filter((a) => a.ai_math_status === 'exploratory_watch').length, t('ai.stat.watch')]]} />
    <Section title={t('ai.byCategory')} lede={t('ai.unit')}><Panel flush><Chart option={option} height={360} /></Panel></Section>
    <div className="panel-pair section">
      <Panel title={t('ai.top')}>
        <Bars rows={view.ranked.slice(0, 10).map((a) => ({ key: a.id, label: a.name, sub: t('ai.' + a.ai_math_status),
          value: view.counts.get(a.id)!, color: pal.q[colors[a.ai_math_status!]], href: href(lang, 'primitive', a.id) }))} />
      </Panel>
      <Panel title={t('ai.tags')}>
        <ul className="plain-list">{topics.map((tag) => <li key={tag}><strong>{t('ai.' + tag)}</strong>
          <div className="small">{view.ranked.filter((a) => a.risk.includes(tag)).map((a, i) => <span key={a.id}>{i > 0 && ' · '}<a href={href(lang, 'primitive', a.id)}>{a.name}</a></span>)}</div>
        </li>)}</ul>
        <details className="math-topic"><summary>{t('ai.sources')}</summary><MathResearch indexed={data} /></details>
      </Panel>
    </div>
    <Section title={t('ai.ranking')}><Panel flush><DataTable rows={view.rows} columns={columns} rowKey={(r) => r.p.id}
      initialSort={{ key: 'sensitive', desc: true }} onRow={(r) => navigate(href(lang, 'project', r.p.id))} maxHeight={560} /></Panel></Section>
  </div>
}
