import { useMemo } from 'react'
import { Loading, PageHead, Reveal, useAsync } from '../components/ui'
import { EV, loadIndexed, type Indexed } from '../data'
import { useT } from '../i18n'
import { href } from '../router'
import { useStore } from '../store'
import { palette } from '../theme'

const PROD = EV.claim | EV.dep | EV.path | EV.source | EV.onchain | EV.search

export function categoryStats(idx: Indexed, cat: string) {
  const projects = idx.summary.projects.filter((p) => p.category === cat)
  const use = new Map<string, number>()
  let shorProjects = 0
  for (const p of projects) {
    let shor = false
    for (const [i, m] of p.e) {
      if (!(m & PROD)) continue
      const a = idx.summary.algorithms[i]
      use.set(a.id, (use.get(a.id) ?? 0) + 1)
      if (a.quantum === 'vulnerable_shor') shor = true
    }
    if (shor) shorProjects++
  }
  const top = [...use].sort((a, b) => b[1] - a[1])
  return { projects, top, shorShare: projects.length ? shorProjects / projects.length : 0 }
}

export default function EcosystemsPage() {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, category, num, pct } = useT()
  const theme = useStore((s) => s.theme)
  const stats = useMemo(() => data?.categories.map((c) => ({ c, ...categoryStats(data, c) })) ?? [], [data])
  if (!data) return <Loading error={error} />
  const pal = palette(theme)
  return (
    <div className="page">
      <PageHead kicker={t('nav.catalog')} title={t('page.ecosystems')} lede={t('page.ecosystems.d')} />
      <div className="eco-list">
        {stats.map((s, i) => (
          <Reveal key={s.c} delay={i * 0.04}>
            <a className="eco-row" href={href(lang, 'ecosystem', s.c)} style={{ ['--c' as string]: pal.category(s.c) }}>
              <span className="eco-name"><span className="dotc" />{category(s.c)}</span>
              <span className="eco-count num">{num(s.projects.length)}<span className="faint"> {t('common.projects')}</span></span>
              <span className="eco-top">{s.top.slice(0, 5).map(([a]) => data.algoById.get(a)?.name).join(' · ')}</span>
              <span className="eco-shor"><span className="faint small">{t('eco.shor')}</span><span className="num">{pct(s.shorShare)}</span></span>
              <span className="arrow">→</span>
            </a>
          </Reveal>
        ))}
      </div>
    </div>
  )
}
