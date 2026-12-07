import { useCallback } from 'react'
import { Chart } from '../components/Chart'
import { EvidenceLegend, Loading, PageHead, Section, useAsync } from '../components/ui'
import { EV_ORDER, loadMethodology } from '../data'
import { useT } from '../i18n'
import type { Palette } from '../theme'

export default function MethodPage() {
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
  return (
    <div className="page">
      <PageHead kicker={t('nav.data')} title={t('m.title')} lede={t('m.lede')} />
      <Section title={t('m.levels')}>
        <div className="levels">
          {EV_ORDER.map((k) => (
            <div key={k} className="level" style={{ ['--c' as string]: `var(--ev-${k})` }}>
              <span className="level-bar" />
              <div><h3>{t(`ev.${k}`)}</h3><p className="muted small">{t(`ev.${k}.d`)}</p></div>
            </div>
          ))}
        </div>
        <EvidenceLegend />
      </Section>
      {data.bench && (
        <Section title={t('m.bench')} lede={t('m.benchLede')}>
          <div className="chart-card"><Chart option={option} height={380} /></div>
          <table className="table" style={{ marginTop: 24 }}>
            <thead><tr><th>{t('m.track')}</th><th className="r">{t('m.recall')}</th><th className="r">{t('m.precision')}</th><th className="r">{t('m.fp')}</th></tr></thead>
            <tbody>{tracks.map(([k, v]) => (
              <tr key={k}><td className="mono small">{k}</td><td className="r num">{pct(v.total.recall)}</td><td className="r num">{pct(v.total.precision_reviewed)}</td><td className="r num">{num(v.total.false_positives)}</td></tr>
            ))}</tbody>
          </table>
        </Section>
      )}
      <Section title={t('m.coverage')}>
        <div className="coverage">{data.coverage.map((c) => <div key={c.status}><span className="num big">{num(c.repos)}</span><span className="faint mono small">{c.status}</span></div>)}</div>
      </Section>
      <Section title={t('m.limits')}>
        <ol className="limits">{(['m.limit1', 'm.limit2', 'm.limit3', 'm.limit4'] as const).map((k) => <li key={k}>{t(k)}</li>)}</ol>
      </Section>
    </div>
  )
}
