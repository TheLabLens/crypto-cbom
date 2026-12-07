import { useCallback, useMemo } from 'react'
import { Chart } from '../components/Chart'
import { DataTable, type Column } from '../components/DataTable'
import { Bars, CountUp, Loading, PageHead, Section, useAsync } from '../components/ui'
import { EV, loadIndexed, watchedMathPrimitives } from '../data'
import { useT } from '../i18n'
import { href, navigate } from '../router'
import { useStore } from '../store'
import { palette, type Palette } from '../theme'

const PROD = EV.claim | EV.dep | EV.path | EV.source | EV.onchain | EV.search
const Q = ['vulnerable_shor', 'vulnerable_grover', 'quantum_safe', 'unknown'] as const
const PQ = new Set(['ml-dsa-44', 'ml-dsa-65', 'ml-dsa-87', 'ml-kem', 'slh-dsa', 'falcon', 'dilithium', 'kyber', 'sphincs-plus'])

export default function QuantumPage() {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, category, num } = useT()
  const theme = useStore((s) => s.theme)
  const view = useMemo(() => {
    if (!data) return null
    const rows = data.summary.projects.map((p) => {
      const shor: string[] = [], pq: string[] = []
      let grover = 0
      for (const [i, m] of p.e) {
        if (!(m & PROD)) continue
        const a = data.summary.algorithms[i]
        if (a.quantum === 'vulnerable_shor') shor.push(a.id)
        if (a.quantum === 'vulnerable_grover') grover++
        if (PQ.has(a.id)) pq.push(a.id)
      }
      return { p, shor, grover, pq }
    })
    const byCat = data.categories.map((c) => {
      const mix = Object.fromEntries(Q.map((q) => [q, 0])) as Record<string, number>
      for (const p of data.summary.projects) if (p.category === c) for (const [i, m] of p.e) if (m & PROD) mix[data.summary.algorithms[i].quantum]++
      return { c, mix }
    })
    const migrate = data.summary.algorithms.filter((a) => a.quantum === 'vulnerable_shor' && a.projects).sort((a, b) => b.projects - a.projects).slice(0, 14)
    return { rows, byCat, migrate, exposed: rows.filter((r) => r.shor.length).length, pq: rows.filter((r) => r.pq.length) }
  }, [data])
  const option = useCallback((p: Palette) => ({
    grid: { left: 110, right: 20, top: 30, bottom: 30 },
    legend: { top: 0, textStyle: { color: p.text2 }, icon: 'roundRect' },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: { type: 'value', axisLabel: { color: p.text3 }, splitLine: { lineStyle: { color: p.line } } },
    yAxis: { type: 'category', data: view?.byCat.map((b) => category(b.c)) ?? [], axisLabel: { color: p.text2 }, axisLine: { lineStyle: { color: p.lineStrong } } },
    series: Q.map((q) => ({
      name: t(`q.${q}`), type: 'bar', stack: 'q', barWidth: 16, itemStyle: { color: p.q[q], borderRadius: 2 },
      data: view?.byCat.map((b) => b.mix[q]) ?? [],
    })),
  }), [view, category, t])
  if (!data || !view) return <Loading error={error} />
  const watched = watchedMathPrimitives(data.summary)
  const pal = palette(theme)
  const cols: Column<(typeof view.rows)[number]>[] = [
    { key: 'name', header: t('tbl.name'), width: 'minmax(160px, 1.5fr)', render: (r) => <span className="cell-strong">{r.p.name}</span>, sort: (r) => r.p.name },
    { key: 'cat', header: t('tbl.category'), width: '120px', render: (r) => <span className="muted">{category(r.p.category)}</span>, sort: (r) => r.p.category },
    { key: 'shor', header: t('q.vulnerable_shor'), width: '110px', align: 'right', render: (r) => <span className="num" style={{ color: pal.q.vulnerable_shor }}>{r.shor.length}</span>, sort: (r) => r.shor.length },
    { key: 'grover', header: t('q.vulnerable_grover'), width: '110px', align: 'right', render: (r) => <span className="num">{r.grover}</span>, sort: (r) => r.grover },
    { key: 'list', header: t('tbl.primitives'), width: 'minmax(200px, 3fr)', render: (r) => <span className="muted small ellipsis">{r.shor.map((a) => data.algoById.get(a)?.name).join(', ')}</span> },
  ]
  return (
    <div className="page">
      <PageHead kicker={t('nav.risk')} title={t('q.title')} lede={t('q.lede')} />
      <div className="q-hero">
        <div className="big-figure"><CountUp value={view.exposed} /><small> / {num(data.summary.projects.length)}</small></div>
        <p className="muted">{t('q.exposed')}</p>
      </div>
      <Section title={t('q.byCategory')}><div className="chart-card"><Chart option={option} height={360} /></div></Section>
      <div className="two-col section">
        <div>
          <h2 className="sub-h">{t('q.migrate')}</h2>
          <Bars rows={view.migrate.map((a) => ({ key: a.id, label: a.name, value: a.projects, color: pal.q.vulnerable_shor, href: href(lang, 'primitive', a.id) }))} />
        </div>
        <div>
          <h2 className="sub-h">{t('q.pq')}</h2>
          {view.pq.length ? (
            <ul className="plain-list">
              {view.pq.map((r) => <li key={r.p.id}><a className="cell-strong" href={href(lang, 'project', r.p.id)}>{r.p.name}</a><span className="faint small"> · {r.pq.map((a) => data.algoById.get(a)?.name).join(', ')}</span></li>)}
            </ul>
          ) : <p className="faint">{t('q.pqNone')}</p>}
        </div>
      </div>
      <Section title={t('ai.overlap')} aside={<a className="btn" href={href(lang, 'ai-math')}>{t('page.ai-math')}</a>}>
        <p>{t('ai.shor', { total: num(watched.length), shor: num(watched.filter((a) => a.quantum === 'vulnerable_shor').length) })}</p>
      </Section>
      <Section title={t('q.ranking')}>
        <DataTable rows={view.rows.filter((r) => r.shor.length)} columns={cols} rowKey={(r) => r.p.id} onRow={(r) => navigate(href(lang, 'project', r.p.id))} initialSort={{ key: 'shor', desc: true }} height={560} />
      </Section>
    </div>
  )
}
