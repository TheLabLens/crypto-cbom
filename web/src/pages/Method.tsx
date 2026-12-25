import * as Tabs from '@radix-ui/react-tabs'
import { Icon } from '../components/Icons'
import { href, navigate, useRoute } from '../router'
import Glossary from './Glossary'
import Guide from './Guide'
import { useCallback, type ReactNode } from 'react'
import { Chart } from '../components/Chart'
import { Accordion } from '../components/kit'
import { GradeByCategory, GradeStrip } from '../components/report'
import { Term } from '../components/Term'
import { Loading, PageHead, Section, useAsync } from '../components/ui'
import { Panel } from '../components/Panel'
import { MiniBar } from '../components/viz'
import { EV_ORDER, GRADES, loadIndexed, loadMethodology, type Methodology } from '../data'
import { useStore } from '../store'
import { useT } from '../i18n'
import type { Palette } from '../theme'

/** Readable value of one scoring constant (objects as "key: value" pairs, bilingual texts in the page language). */
function constText(v: unknown, lang: 'zh' | 'en'): string {
  if (Array.isArray(v)) return v.join(', ')
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    if (typeof o.zh === 'string' && typeof o.en === 'string') return o[lang] as string
    return Object.entries(o).map(([k, x]) => `${k}: ${constText(x, lang)}`).join(' · ')
  }
  return String(v)
}

// One-constant sensitivity of the scoring_version 1 grades, from the R3 calibration on the same database
// (grade counts A/B/C/D/E among scored projects, number of projects whose grade changes, sample grades).
// Not recomputed by the export: the page states the version and date it comes from.
const SENSITIVITY_FROM = { v: 1, date: '2026-12-16' }
const SENSITIVITY: [string, string, string, string][] = [
  ['base', '8/57/58/65/43', '—', 'D / D / C / C / C'],
  ['lq02', '7/56/60/65/43', '3', 'D / D / C / C / C'],
  ['lq04', '8/63/52/64/44', '7', 'D / D / C / C / C'],
  ['ls015', '8/59/50/51/63', '36', 'D / D / C / C / C'],
  ['ls03', '7/63/66/69/26', '40', 'C / C / B / B / C'],
  ['nocause', '8/57/53/54/59', '21', 'D / D / C / C / C'],
]

// Dimension and its formula; the formulas are notation and stay visible in plain mode (design §5.21).
const FORMULAS: [string, string][] = [
  ['q', 'Q = λ_Q × (1 − Π_f (1 − max_e QS(e) × d(e)))'],
  ['s', 'S = 1 − Π_L (1 − λ_lib × D_L)'],
  ['f', 'F = 1 − Π_h (1 − E_h)'],
  ['r', 'R = 100 × (1 − (1 − Q)(1 − S)(1 − F))'],
  ['c', 'C = 100 × Σ_r w(r) × cov(r) / Σ_r w(r)'],
]
function ScoringMethod({ s }: { s: Methodology['scoring'] }) {
  const { t, lang, num } = useT()
  const cuts = s.grade_cuts, anchors = s.grade_anchors
  const bands = GRADES.map((g, i) => {
    const lo = i === 0 ? 0 : cuts[GRADES[i - 1] as keyof typeof cuts]
    const hi = i === GRADES.length - 1 ? 100 : cuts[g as keyof typeof cuts]
    return { g, lo, hi }
  })
  const idx = useAsync(loadIndexed, [])
  const mode = useStore((st) => st.mode)
  // Sensitivity and constants are reference tables: collapsed in plain mode, open in expert mode (design §13.3).
  const fold = (value: string, kicker: string, title: string, lede: string, body: () => ReactNode) => (
    <section className="section" id={value}>
      <Accordion key={mode} defaultValue={mode === 'expert' ? [value] : []} items={[{
        value, head: <span className="acc-head"><span className="kicker">{kicker}</span><span className="acc-title">{title}</span><span className="faint small">{lede}</span></span>, body,
      }]} />
    </section>
  )
  return (
    <>
      <Section kicker={t('ms.k')} title={t('ms.title')} lede={t('ms.lede')}>
        <div className="ms-why">
          <h3 className="sub-h">{t('ms.why')}</h3>
          <ol className="limits">{[1, 2, 3, 4].map((n) => <li key={n}>{t(`ms.why${n}`)}</li>)}</ol>
          <p className="notice">{t('ms.assumption')} <Term id="planning-likelihood" /></p>
        </div>
        <div className="table-scroll">
          <table className="table formula-table">
            <thead><tr><th>{t('m.col.dim')}</th><th>{t('m.col.measures')}</th><th>{t('m.col.formula')}</th></tr></thead>
            <tbody>{FORMULAS.map(([k, f]) => (
              <tr key={k}>
                <td className="cell-strong">{mode === 'expert' && <span className="dim-key mono">{k.toUpperCase()}</span>} {t(`dim.${k}`)}</td>
                <td className="muted small">{t(`ms.${k}`)}</td>
                <td><code className="formula">{f}</code></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Section>

      <Section kicker={t('ms.k.grades')} title={t('ms.grades')} lede={t('ms.grades.d')}>
        <div className="ref-axis" role="img" aria-label={bands.map((b) => `${b.g} ${b.lo}–${b.hi}`).join(', ')}>
          <div className="ref-track">
            {bands.map((b) => <span key={b.g} className="ref-band" style={{ left: `${b.lo}%`, width: `${b.hi - b.lo}%`, ['--g' as string]: `var(--grade-${b.g})` }}><b>{b.g}</b></span>)}
            {GRADES.map((g) => <span key={g} className="ref-tick" style={{ left: `${anchors[g]}%` }}><span>{num(anchors[g])}</span></span>)}
          </div>
          <div className="ref-scale mono small faint"><span>0</span><span>50</span><span>100</span></div>
        </div>
        <table className="table">
          <thead><tr><th>{t('tbl.grade')}</th><th>{t('ms.case')}</th><th className="r">{t('ms.refR')}</th><th className="r">{t('ms.range')}</th></tr></thead>
          <tbody>{bands.map((b) => (
            <tr key={b.g}>
              <td><span className="mono" style={{ color: `var(--grade-${b.g})`, fontWeight: 600 }}>{b.g}</span></td>
              <td>{t(`ref.${b.g}`)}</td>
              <td className="r num">{anchors[b.g]}</td>
              <td className="r num">{b.lo} – {b.hi === 100 ? '100' : `< ${b.hi}`}</td>
            </tr>
          ))}</tbody>
        </table>
        <p className="faint small">{t('ms.cuts.d')}</p>
      </Section>

      <Section kicker={t('ms.k.dist')} title={t('ms.dist')} lede={t('ms.dist.d', {
        scored: num(s.distribution.statuses.scored), provisional: num(s.distribution.statuses.provisional),
        unconfirmed: num(s.distribution.statuses.unconfirmed), unscored: num(s.distribution.statuses.unscored),
      })}>
        <div className="mix-row"><span className="tag">{t('ms.all')}</span><GradeStrip counts={s.distribution.grades} /></div>
        <Panel flush>{idx.data ? <GradeByCategory idx={idx.data} height={80 + idx.data.categories.length * 30} /> : <div className="chart-ph" aria-hidden="true" />}</Panel>
      </Section>

      {fold('sensitivity', t('ms.k.sens'), t('ms.sens'), t('ms.sens.d'), () => (<>
        <table className="table">
          <thead><tr><th>{t('ms.change')}</th><th className="r">A/B/C/D/E</th><th className="r">{t('ms.changed')}</th><th className="r">{t('ms.samples')}</th></tr></thead>
          <tbody>{SENSITIVITY.map(([k, d, n, sample]) => (
            <tr key={k}><td>{t(`ms.sens.${k}`)}</td><td className="r num">{d}</td><td className="r num">{n}</td><td className="r num">{sample}</td></tr>
          ))}</tbody>
        </table>
        <p className="faint small">{t('ms.sens.note', SENSITIVITY_FROM)}</p>
      </>))}

      {fold('constants', t('ms.k.const'), t('ms.const'), t('ms.const.d', { v: s.scoring_version, at: s.generated_at }), () => (
        <table className="table const-table">
          <thead><tr><th>{t('ms.key')}</th><th>{t('ms.value')}</th><th>{t('ms.meaning')}</th></tr></thead>
          <tbody>{Object.entries(s.constants).map(([k, v]) => (
            <tr key={k}><td className="mono small">{k}</td><td className="mono small const-val">{constText(v, lang)}</td><td className="small muted">{t(`mc.${k}`)}</td></tr>
          ))}</tbody>
        </table>
      ))}
    </>
  )
}

const sections = ['method', 'glossary', 'guide'] as const

export default function MethodPage() {
  const { t, lang } = useT()
  const { query } = useRoute()
  const tab = query.has('term') ? 'glossary' : sections.find(key => key === query.get('tab')) ?? 'method'
  return (
    <div className="page method-page">
      <PageHead title={<><Icon name="method" size={22} />{t('nav.method')}</>} lede={t('page.method.d')} />
      <Tabs.Root value={tab} onValueChange={tab => navigate(href(lang, 'method', '', { tab }))}>
        <Tabs.List className="k-tab-list" aria-label={t('nav.method')}>
          {sections.map(key => <Tabs.Trigger key={key} value={key} className="k-tab">{t(`m.tab.${key}`)}</Tabs.Trigger>)}
        </Tabs.List>
        <Tabs.Content value="method"><Scoring /></Tabs.Content>
        <Tabs.Content value="glossary"><Glossary /></Tabs.Content>
        <Tabs.Content value="guide"><Guide /></Tabs.Content>
      </Tabs.Root>
    </div>
  )
}

function Scoring() {
  const { data, error } = useAsync(loadMethodology, [])
  const { t, pct, num } = useT()
  const tracks = data?.bench ? Object.entries(data.bench.tracks) : []
  const option = useCallback((p: Palette) => ({
    grid: { left: 260, right: 40, top: 30, bottom: 30 },
    legend: { top: 0, textStyle: { color: p.text2 } },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: number) => `${(v * 100).toFixed(1)}%` },
    xAxis: { type: 'value', max: 1, axisLabel: { color: p.text3, formatter: (v: number) => `${v * 100}%` }, splitLine: { lineStyle: { color: p.line } } },
    yAxis: { type: 'category', inverse: true, data: tracks.map(([k]) => k), axisLabel: { color: p.text2, fontFamily: 'IBM Plex Mono', fontSize: 11 } },
    series: [
      { name: t('m.recall'), type: 'bar', barGap: '20%', barWidth: 9, data: tracks.map(([, v]) => v.total.recall ?? 0), itemStyle: { color: p.ev.source, borderRadius: 2 } },
      { name: t('m.precision'), type: 'bar', barWidth: 9, data: tracks.map(([, v]) => v.total.precision_reviewed ?? 0), itemStyle: { color: p.ev.dep, borderRadius: 2 } },
    ],
  }), [tracks, t])
  if (!data) return <Loading error={error} />
  // The bench chart's table view is the full table (design §5.21); there is no separate table under it.
  const benchTable = {
    head: [t('m.track'), t('m.recall'), t('m.precision'), t('m.fp')],
    rows: tracks.map(([k, v]) => [<span className="mono small">{k}</span>, pct(v.total.recall), pct(v.total.precision_reviewed), num(v.total.false_positives)]),
  }
  const scope = {
    snapshots: num(data.coverage.reduce((sum, row) => sum + row.repos, 0)),
    repos: num(data.source_repos),
    projects: num(data.onchain_projects),
  }
  const coverMax = Math.max(1, ...data.coverage.map((c) => c.repos))
  return (
    <>
      <Section first title={t('m.levels')} lede={t('m.lede')}>
        <table className="table levels-table">
          <thead><tr><th className="lv-swatch"><span className="sr-only">{t('m.col.colour')}</span></th><th>{t('m.col.level')}</th><th>{t('m.col.meaning')}</th></tr></thead>
          <tbody>{EV_ORDER.map((k) => (
            <tr key={k}>
              <td className="lv-swatch"><span className="ev-swatch" style={{ background: `var(--ev-${k})` }} aria-hidden="true" /></td>
              <td className="cell-strong">{t(`ev.${k}`)}</td>
              <td className="muted small">{t(`ev.${k}.d`)}</td>
            </tr>
          ))}</tbody>
        </table>
      </Section>
      {data.scoring && <ScoringMethod s={data.scoring} />}
      {data.bench && (
        <Section title={t('m.bench')} lede={t('m.benchLede', { n: num(data.bench.label_projects) })}>
          <Panel flush><Chart option={option} height={380} table={benchTable} label={t('m.bench')} narrowView="table" /></Panel>
        </Section>
      )}
      <Section title={t('m.coverage')}>
        <table className="table coverage-table">
          <thead><tr><th>{t('m.col.status')}</th><th className="r">{t('m.col.repos')}</th></tr></thead>
          <tbody>{data.coverage.map((c) => (
            <tr key={c.status}><td className="mono small">{c.status}</td><td className="r"><MiniBar value={c.repos} max={coverMax} color="var(--accent)" width={160} /></td></tr>
          ))}</tbody>
        </table>
      </Section>
      <Section title={t('m.limits')}>
        <ol className="limits">{(['m.limit1', 'm.limit2', 'm.limit3', 'm.limit4'] as const).map((k) => <li key={k}>{t(k, scope)}</li>)}</ol>
      </Section>
    </>
  )
}
