import { useCallback, useMemo } from 'react'
import { Chart } from '../components/Chart'
import { DataTable, type Column } from '../components/DataTable'
import { GradeStrip } from '../components/report'
import { Loading, PageHead, Section, useAsync } from '../components/ui'
import { Panel } from '../components/Panel'
import { MiniBar } from '../components/viz'
import { GRADES, gradeOfR, loadIndexed, type Grade, type Indexed } from '../data'
import { useT } from '../i18n'
import { typeRows, type TypeRow } from '../lib/rollups'
import { href, navigate } from '../router'
import { useStore } from '../store'
import { palette, type Palette } from '../theme'

/** Category × purpose cells: repositories, projects with such a repository, and their mean R (scored projects). */
export function directoryCells(idx: Indexed) {
  const tax = idx.summary.taxonomy
  const cells = idx.categories.map(() => tax.purposes.map(() => ({ repos: 0, projects: 0, rSum: 0, rN: 0 })))
  for (const p of idx.summary.projects) {
    const y = idx.categories.indexOf(p.category)
    const s = idx.scores.get(p.id)
    for (const [x, n] of p.purposes) {
      const cell = cells[y][x]
      cell.repos += n
      cell.projects++
      if (s && s.status !== 'unscored') { cell.rSum += s.r; cell.rN++ }
    }
  }
  return cells
}

export function gradeCounts(idx: Indexed, category: string) {
  const n: Partial<Record<Grade, number>> = {}
  for (const p of idx.summary.projects) {
    const s = idx.scores.get(p.id)
    if (p.category === category && s?.status === 'scored' && s.grade) n[s.grade] = (n[s.grade] ?? 0) + 1
  }
  return n
}

export default function DirectoryPage() {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, category, num } = useT()
  const theme = useStore((s) => s.theme)
  const mode = useStore((s) => s.mode)
  const cells = useMemo(() => (data ? directoryCells(data) : []), [data])
  const types = useMemo(() => (data ? typeRows(data) : []), [data])
  const letter = (r: number) => (r < 0 || !data ? '–' : gradeOfR(r, data.summary.grading.cuts))
  const option = useCallback((p: Palette) => {
    if (!data) return {}
    const tax = data.summary.taxonomy
    const cuts = data.summary.grading.cuts
    const items = cells.flatMap((row, y) => row.map((c, x) => c.repos ? {
      value: [x, y, c.rN ? +(c.rSum / c.rN).toFixed(1) : -1], repos: c.repos, projects: c.projects,
    } : null).filter((v) => v !== null))
    return {
      grid: { left: 130, right: 24, top: 64, bottom: 70 },
      tooltip: {
        formatter: (x: { data: { value: [number, number, number]; repos: number; projects: number } }) => {
          const [px, py, r] = x.data.value
          const head = `<b>${category(data.categories[py])}</b> × <b>${t(`purpose.${tax.purposes[px]}`)}</b>`
          const risk = r < 0 ? t('dir.noRisk') : `${t('grade.aria', { g: letter(r) })} · ${mode === 'plain' ? t('dir.riskPlain', { r: Math.round(r) }) : t('dir.riskExpert', { r })}`
          return `${head}<br/>${t('dir.cell', { repos: x.data.repos, projects: x.data.projects })}<br/>${risk}`
        },
      },
      xAxis: { type: 'category', position: 'top', data: tax.purposes.map((k) => t(`purpose.${k}`)), splitArea: { show: false },
        axisLabel: { color: p.text2, interval: 0, rotate: 0, fontSize: 12 }, axisLine: { lineStyle: { color: p.lineStrong } }, axisTick: { show: false } },
      yAxis: { type: 'category', inverse: true, data: data.categories.map(category), axisLabel: { color: p.text2 }, axisLine: { lineStyle: { color: p.lineStrong } }, axisTick: { show: false } },
      // Discrete grade bands from the published cuts, so every cell takes one grade colour (§11.2).
      visualMap: {
        type: 'piecewise', dimension: 2, orient: 'horizontal', left: 'center', bottom: 6, itemWidth: 14, itemHeight: 12,
        textStyle: { color: p.text3 }, selectedMode: false,
        pieces: [
          { min: -1.5, max: -0.5, label: t('dir.noScore'), color: p.grade['?'] },
          { min: 0, lt: cuts.A, label: 'A', color: p.grade.A }, { gte: cuts.A, lt: cuts.B, label: 'B', color: p.grade.B },
          { gte: cuts.B, lt: cuts.C, label: 'C', color: p.grade.C }, { gte: cuts.C, lt: cuts.D, label: 'D', color: p.grade.D },
          { gte: cuts.D, max: 100, label: 'E', color: p.grade.E },
        ],
      },
      series: [{
        type: 'heatmap', data: items, itemStyle: { borderColor: p.bg, borderWidth: 3, borderRadius: 6 },
        label: { show: true, color: p.gradeInk, fontFamily: 'IBM Plex Mono', fontSize: 12, fontWeight: 600,
          formatter: (x: { data: { repos: number; value: [number, number, number] } }) => `${letter(x.data.value[2])} · ${x.data.repos}` },
        emphasis: { itemStyle: { borderColor: p.text, borderWidth: 2 } },
      }],
    }
  }, [data, cells, category, t, mode])
  if (!data) return <Loading error={error} />
  const tax = data.summary.taxonomy
  const pal = palette(theme)
  const table = {
    head: [t('tbl.type'), ...tax.purposes.map((k) => t(`purpose.${k}`))],
    rows: cells.map((row, y) => [category(data.categories[y]), ...row.map((c) => (c.repos ? `${letter(c.rN ? +(c.rSum / c.rN).toFixed(1) : -1)} · ${num(c.repos)}` : '—'))]),
  }
  const cuts = data.summary.grading.cuts
  const pct = (v: number) => `${Math.round(v)}%`
  const badShare = (g: TypeRow['grades']) => {
    const total = GRADES.reduce((s, k) => s + (g[k] ?? 0), 0)
    return total ? ((g.D ?? 0) + (g.E ?? 0)) / total : -1
  }
  const cols: Column<TypeRow>[] = [
    { key: 'name', header: t('dir.col.type'), width: 'minmax(160px, 1.2fr)', sort: (r) => category(r.cat), render: (r) => (
      <span className="type-cell" style={{ ['--c' as string]: pal.category(r.cat) }}>
        <a className="cell-strong" href={href(lang, 'type', r.cat)} onClick={(e) => e.stopPropagation()}><span className="dotc" />{category(r.cat)}</a>
        <span className="faint ellipsis" title={t(`type.${r.cat}.short`)}>{t(`type.${r.cat}.short`)}</span>
      </span>
    ) },
    { key: 'n', header: t('dir.col.projects'), width: '96px', align: 'right', render: (r) => <span className="num">{num(r.n)}</span>, sort: (r) => r.n },
    { key: 'repos', header: t('dir.col.repos'), width: '128px', align: 'right', render: (r) => <span className="num">{num(r.repos)}</span>, sort: (r) => r.repos },
    { key: 'scanned', header: t('dir.col.scanned'), width: '128px', align: 'right', sort: (r) => r.scanned,
      render: (r) => <MiniBar value={100 * r.scanned} max={100} color="var(--ev-source)" format={pct} width={32} /> },
    { key: 'grades', header: t('dir.col.grades'), width: '150px', render: (r) => <GradeStrip counts={r.grades} size="sm" />, sort: (r) => badShare(r.grades) },
    { key: 'median', header: t('dir.col.median'), width: '120px', align: 'right', sort: (r) => r.median ?? -1,
      render: (r) => <MiniBar value={r.median} max={100} color={r.median == null ? 'var(--grade-none)' : `var(--grade-${gradeOfR(r.median, cuts)})`} format={(v) => v.toFixed(1)} width={28} /> },
    { key: 'exposed', header: t('dir.col.exposed'), width: '176px', align: 'right', sort: (r) => r.exposedNoPq,
      render: (r) => <MiniBar value={100 * r.exposedNoPq} max={100} color="var(--q-shor)" format={pct} width={48} /> },
  ]
  // The range form keeps grade letters out of the plain-mode legend text (AC-6 reads loose letters as dimension codes).
  const legend = <>{t('dir.gradeNote', { grades: `${GRADES[0]}–${GRADES[GRADES.length - 1]}` })}{mode === 'plain' && <> {t('dir.legend.bars')}</>}</>
  return (
    <div className="page wide">
      <PageHead kicker={t('nav.catalog')} title={t('page.directory')} lede={t('dir.lede')} />
      <Panel flush className="types-panel">
        <DataTable testid="types-table" rows={types} columns={cols} rowKey={(r) => r.cat} onRow={(r) => navigate(href(lang, 'type', r.cat))}
          maxHeight={520} minWidth={980} sticky={1} legend={legend} />
      </Panel>
      <Section title={t('dir.heat')} lede={t('dir.heat.d')}>
        <Panel flush className="heat-card">
          <Chart option={option} height={110 + data.categories.length * 52} table={table} label={t('page.directory')} narrowView="table"
            onClick={(x) => {
              const v = (x.data as { value?: [number, number] })?.value
              if (v) navigate(href(lang, 'projects', '', { type: data.categories[v[1]], purpose: tax.purposes[v[0]] }))
            }} />
          <p className="faint small">{t('dir.legend')} {t('dir.how')}</p>
        </Panel>
      </Section>
    </div>
  )
}
