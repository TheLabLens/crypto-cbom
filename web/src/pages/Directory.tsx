import { useCallback, useMemo } from 'react'
import { Chart } from '../components/Chart'
import { GradeStrip } from '../components/report'
import { Loading, PageHead, Reveal, Section, useAsync } from '../components/ui'
import { Panel } from '../components/Panel'
import { GRADES, gradeOfR, loadIndexed, type Grade, type Indexed } from '../data'
import { useT } from '../i18n'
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
  return (
    <div className="page wide">
      <PageHead kicker={t('nav.catalog')} title={t('page.directory')} lede={t('dir.lede')} />
      <Panel flush className="heat-card">
        <Chart option={option} height={110 + data.categories.length * 52} table={table} label={t('page.directory')} narrowView="table"
          onClick={(x) => {
            const v = (x.data as { value?: [number, number] })?.value
            if (v) navigate(href(lang, 'projects', '', { type: data.categories[v[1]], purpose: tax.purposes[v[0]] }))
          }} />
        <p className="faint small">{t('dir.legend')} {t('dir.how')}</p>
      </Panel>
      <Section kicker={t('nav.types')} title={t('dir.types')} lede={t('dir.types.d')}>
        <div className="type-grid">
          {data.categories.map((c, i) => {
            const n = data.summary.projects.filter((p) => p.category === c).length
            return (
              <Reveal key={c} delay={i * 0.03}>
                <a className="type-card" href={href(lang, 'type', c)} style={{ ['--c' as string]: pal.category(c) }}>
                  <span className="type-name"><span className="dotc" />{category(c)}<span className="arrow">→</span></span>
                  <span className="faint small">{t(`type.${c}.short`)}</span>
                  <span className="type-count"><span className="num">{num(n)}</span> <span className="faint">{t('common.projects')}</span></span>
                  <GradeStrip counts={gradeCounts(data, c)} />
                </a>
              </Reveal>
            )
          })}
        </div>
        <p className="faint small">{t('dir.gradeNote', { grades: GRADES.join(' ') })}</p>
      </Section>
    </div>
  )
}
