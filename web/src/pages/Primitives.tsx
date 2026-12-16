import { useCallback, useMemo, useState } from 'react'
import { Chart } from '../components/Chart'
import { DataTable, type Column } from '../components/DataTable'
import { Select } from '../components/kit'
import { Loading, PageHead, QuantumChip, Section, useAsync } from '../components/ui'
import { Panel } from '../components/Panel'
import { loadIndexed, type Algorithm } from '../data'
import { useT } from '../i18n'
import { href, navigate } from '../router'
import { FAMILY_HUES, type Palette } from '../theme'
const Q = ['vulnerable_shor', 'vulnerable_grover', 'quantum_safe', 'unknown'] as const

export default function PrimitivesPage() {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, family, primitive, num } = useT()
  const [fam, setFam] = useState('all')
  const used = useMemo(() => data?.summary.algorithms.filter((a) => a.projects > 0) ?? [], [data])
  // Stacked bar per family: primitives with at least one project, by quantum status; a click filters the table (§11.5).
  const fams = useMemo(() => [...new Set(used.map((a) => a.family))].sort((x, y) => used.filter((a) => a.family === y).length - used.filter((a) => a.family === x).length), [used])
  const option = useCallback((p: Palette) => ({
    grid: { left: 120, right: 24, top: 34, bottom: 24 },
    legend: { top: 0, textStyle: { color: p.text2 }, icon: 'roundRect' },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: { type: 'value', minInterval: 1, axisLabel: { color: p.text3 }, splitLine: { lineStyle: { color: p.line } } },
    yAxis: { type: 'category', inverse: true, data: fams.map(family), axisLabel: { color: p.text2 }, axisLine: { lineStyle: { color: p.lineStrong } } },
    series: Q.map((q) => ({
      name: t(`q.${q}`), type: 'bar', stack: 'q', barWidth: 16, itemStyle: { color: p.q[q], borderRadius: 2 }, cursor: 'pointer',
      data: fams.map((f) => used.filter((a) => a.family === f && a.quantum === q).length),
    })),
  }), [used, fams, family, t])
  if (!data) return <Loading error={error} />
  const rows = used.filter((a) => fam === 'all' || a.family === fam)
  const cols: Column<Algorithm>[] = [
    { key: 'name', header: t('tbl.name'), width: 'minmax(180px, 2fr)', render: (a) => <span className="cell-strong">{a.name}</span>, sort: (a) => a.name },
    { key: 'family', header: t('tbl.family'), width: '140px', render: (a) => family(a.family), sort: (a) => a.family },
    { key: 'type', header: t('tbl.type'), width: '130px', render: (a) => <span className="muted">{primitive(a.primitive)}</span>, sort: (a) => a.primitive },
    { key: 'q', header: t('tbl.quantum'), width: '150px', render: (a) => <QuantumChip q={a.quantum} />, sort: (a) => a.quantum },
    { key: 'n', header: t('tbl.projects'), width: '96px', align: 'right', render: (a) => <span className="num">{num(a.projects)}</span>, sort: (a) => a.projects },
  ]
  return (
    <div className="page wide">
      <PageHead kicker={t('nav.catalog')} title={t('page.primitives')} lede={t('page.primitives.d')} />
      <div className="split-chart">
        <Panel flush><Chart option={option} height={80 + fams.length * 34} label={t('a.byFamily')}
          onClick={(x) => { const i = (x as { dataIndex?: number }).dataIndex; if (i != null && fams[i]) setFam(fams[i]) }} /></Panel>
        <div>
          <div className="toolbar-row">
            <Select label={t('tbl.family')} value={fam} onChange={setFam} options={[{ value: 'all', label: t('filter.all') }, ...data.families.map((f) => ({ value: f, label: family(f) }))]} />
          </div>
          <DataTable rows={rows} columns={cols} rowKey={(a) => a.id} onRow={(a) => navigate(href(lang, 'primitive', a.id))} initialSort={{ key: 'n', desc: true }} height={480} />
        </div>
      </div>
      <Section title={t('a.byFamily')}>
        <div className="family-grid">
          {data.families.map((f) => {
            const list = used.filter((a) => a.family === f)
            if (!list.length) return null
            return (
              <div key={f} className="fam-col">
                <h3><span className="dotc" style={{ background: FAMILY_HUES[f] ?? 'var(--accent)' }} />{family(f)}</h3>
                <ul>{list.sort((a, b) => b.projects - a.projects).map((a) => <li key={a.id}><a href={href(lang, 'primitive', a.id)}>{a.name}</a><span className="faint num">{a.projects}</span></li>)}</ul>
              </div>
            )
          })}
        </div>
      </Section>
    </div>
  )
}
