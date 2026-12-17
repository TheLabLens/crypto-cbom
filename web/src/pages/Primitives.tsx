import { useCallback, useMemo, useState } from 'react'
import { Chart } from '../components/Chart'
import { DataTable, type Column } from '../components/DataTable'
import { Select } from '../components/kit'
import { Loading, Notice, PageHead, QuantumChip, useAsync } from '../components/ui'
import { Panel } from '../components/Panel'
import { loadIndexed, loadLibs, type Algorithm } from '../data'
import { useT } from '../i18n'
import { replacementLabelKey } from '../lib/pq'
import { href, navigate } from '../router'
import { type Palette } from '../theme'
const Q = ['vulnerable_shor', 'vulnerable_grover', 'quantum_safe', 'unknown'] as const

export default function PrimitivesPage() {
  const { data, error } = useAsync(loadIndexed, [])
  // Library counts fill in when libs.json resolves; the table does not wait for it.
  const libs = useAsync(loadLibs, [])
  const libCount = useMemo(() => {
    const n = new Map<string, number>()
    for (const l of libs.data ?? []) for (const a of l.algos) n.set(a, (n.get(a) ?? 0) + 1)
    return n
  }, [libs.data])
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
  const aiKey = (a: Algorithm) => (a.ai_math_status === 'parameter_sensitive' || a.ai_math_status === 'exploratory_watch' ? `ai.${a.ai_math_status}` : null)
  const cols: Column<Algorithm>[] = [
    { key: 'name', header: t('tbl.name'), width: 'minmax(180px, 2fr)', render: (a) => <span className="cell-strong">{a.name}</span>, sort: (a) => a.name },
    { key: 'family', header: t('tbl.family'), width: '140px', render: (a) => family(a.family), sort: (a) => a.family },
    { key: 'type', header: t('tbl.type'), width: '130px', render: (a) => <span className="muted">{primitive(a.primitive)}</span>, sort: (a) => a.primitive },
    { key: 'q', header: t('tbl.quantum'), width: '150px', render: (a) => <QuantumChip q={a.quantum} />, sort: (a) => a.quantum },
    { key: 'n', header: t('tbl.projects'), width: '96px', align: 'right', render: (a) => <span className="num">{num(a.projects)}</span>, sort: (a) => a.projects },
    { key: 'libs', header: t('pr.col.libs'), width: '100px', align: 'right', sort: (a) => (libs.data ? libCount.get(a.id) ?? 0 : -1),
      render: (a) => libs.error ? <span className="faint">—</span> : libs.data ? <span className="num">{num(libCount.get(a.id) ?? 0)}</span> : <span className="faint">…</span> },
    { key: 'repl', header: t('pr.col.replacement'), width: '150px', sort: (a) => replacementLabelKey(a),
      render: (a) => <span className="muted ellipsis" title={t(replacementLabelKey(a))}>{t(replacementLabelKey(a))}</span> },
    { key: 'ai', header: t('pr.col.ai'), width: '130px', sort: (a) => aiKey(a) ?? '',
      render: (a) => { const k = aiKey(a); return k ? <span className="muted ellipsis">{t(k)}</span> : <span className="faint">—</span> } },
  ]
  return (
    <div className="page wide">
      <PageHead kicker={t('nav.catalog')} title={t('page.primitives')} lede={t('page.primitives.d')} />
      {libs.error && <Notice>{t('pr.libsFailed')}</Notice>}
      <div className="split-chart">
        <Panel flush><Chart option={option} height={80 + fams.length * 34} label={t('a.byFamily')}
          onClick={(x) => { const i = (x as { dataIndex?: number }).dataIndex; if (i != null && fams[i]) setFam(fams[i]) }} /></Panel>
        <div>
          <div className="toolbar-row">
            <Select label={t('tbl.family')} value={fam} onChange={setFam} options={[{ value: 'all', label: t('filter.all') }, ...data.families.map((f) => ({ value: f, label: family(f) }))]} />
          </div>
          <DataTable rows={rows} columns={cols} rowKey={(a) => a.id} onRow={(a) => navigate(href(lang, 'primitive', a.id))} initialSort={{ key: 'n', desc: true }} height={480} minWidth={1080} sticky={1} />
        </div>
      </div>
    </div>
  )
}
