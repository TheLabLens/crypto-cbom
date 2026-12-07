import { useCallback, useMemo, useState } from 'react'
import { Chart } from '../components/Chart'
import { DataTable, type Column } from '../components/DataTable'
import { Select } from '../components/kit'
import { Loading, PageHead, QuantumChip, Section, useAsync } from '../components/ui'
import { loadIndexed, type Algorithm } from '../data'
import { useT } from '../i18n'
import { href, navigate } from '../router'
import { FAMILY_HUES, type Palette } from '../theme'

export default function PrimitivesPage() {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, family, primitive, num } = useT()
  const [fam, setFam] = useState('all')
  const used = useMemo(() => data?.summary.algorithms.filter((a) => a.projects > 0) ?? [], [data])
  const option = useCallback((p: Palette) => {
    const fams = [...new Set(used.map((a) => a.family))]
    return {
      tooltip: { formatter: (x: { name: string; value: number }) => `${x.name}<br/><b>${x.value}</b> ${t('common.projects')}` },
      series: [{
        type: 'sunburst', radius: ['14%', '96%'], sort: 'desc', nodeClick: false,
        itemStyle: { borderColor: p.bg, borderWidth: 1.5 },
        label: { color: p.text, fontSize: 11, minAngle: 6 },
        emphasis: { focus: 'ancestor' },
        levels: [{}, { r0: '14%', r: '42%', label: { rotate: 'tangential', fontSize: 12, fontWeight: 600 } }, { r0: '42%', r: '96%', label: { align: 'right', minAngle: 4 } }],
        data: fams.map((f) => ({
          name: family(f), itemStyle: { color: p.family(f) },
          children: used.filter((a) => a.family === f).map((a) => ({ name: a.name, value: a.projects, id: a.id, itemStyle: { color: p.family(f), opacity: 0.55 + 0.4 * (a.quantum === 'vulnerable_shor' ? 1 : 0.3), borderColor: p.q[a.quantum] } })),
        })),
      }],
    }
  }, [used, family, t])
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
        <div className="chart-card"><Chart option={option} height={560} onClick={(x) => { const id = (x.data as { id?: string })?.id; if (id) navigate(href(lang, 'primitive', id)) }} /></div>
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
