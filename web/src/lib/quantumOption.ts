// ECharts option for the quantum page share chart (design §10): 100 % stacked bars per type, L1 on top.
import type { Palette } from '../theme.ts'

export const QSTATES = ['exposed_nopq', 'exposed_pq', 'clear'] as const
export type QState = (typeof QSTATES)[number]
export interface QuantumRow { cat: string; label: string; counts: Record<QState, number> }

export function quantumShareOption(rows: QuantumRow[], pal: Palette, t: (key: string) => string, highlight?: string) {
  const color: Record<QState, string> = { exposed_nopq: pal.q.vulnerable_shor, exposed_pq: pal.q.vulnerable_grover, clear: pal.q.quantum_safe }
  const total = (r: QuantumRow) => QSTATES.reduce((s, k) => s + r.counts[k], 0)
  return {
    grid: { left: 150, right: 24, top: 34, bottom: 28 },
    legend: { top: 0, textStyle: { color: pal.text2 }, icon: 'roundRect' },
    tooltip: {
      trigger: 'axis', axisPointer: { type: 'shadow' },
      formatter: (items: { dataIndex: number }[]) => {
        const r = rows[items[0]?.dataIndex ?? 0]
        if (!r) return ''
        return `${r.label}<br/>` + QSTATES.map((k) => `${t(`qs.${k}`)}: ${r.counts[k]} (${share(r.counts[k], total(r))}%)`).join('<br/>')
      },
    },
    xAxis: { type: 'value', max: 100, splitNumber: 4, axisLabel: { color: pal.text3, formatter: '{value}%' }, splitLine: { lineStyle: { color: pal.line } } },
    yAxis: {
      type: 'category', inverse: true, data: rows.map((r) => `${r.label} · ${total(r)}`),
      axisLabel: { color: pal.text2 }, axisLine: { lineStyle: { color: pal.lineStrong } },
    },
    series: QSTATES.map((k) => ({
      name: t(`qs.${k}`), type: 'bar', stack: 'q', barWidth: 16,
      itemStyle: { color: color[k], borderRadius: 2 },
      data: rows.map((r) => ({
        value: share(r.counts[k], total(r)),
        itemStyle: { opacity: !highlight || highlight === r.cat ? 1 : 0.45 },
      })),
    })),
  }
}

const share = (n: number, total: number) => (total ? Math.round((1000 * n) / total) / 10 : 0)
