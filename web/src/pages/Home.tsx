import { lazy, Suspense, useMemo } from 'react'
import { motion } from 'motion/react'
import { GccEmblem } from '../components/GccLogo'
import { GradeByCategory } from '../components/report'
import { EvidenceLegend, Loading, Reveal, StatStrip, useAsync } from '../components/ui'
import { EV, loadGlossary, loadIndexed, loadMethodology } from '../data'
import { useT } from '../i18n'
import { GROUPS } from '../nav'
import { href } from '../router'
import { useStore } from '../store'

const HeroAtlas = lazy(() => import('./HeroAtlas'))
const PRODUCTION = EV.claim | EV.dep | EV.path | EV.source | EV.onchain | EV.search

export function Home() {
  const idx = useAsync(loadIndexed, [])
  const method = useAsync(loadMethodology, [])
  const glossary = useAsync(loadGlossary, [])
  const { t, lang, num, pct } = useT()
  const setSearchOpen = useStore((s) => s.setSearchOpen)

  const metrics = useMemo(() => {
    if (!idx.data) return null
    const { summary } = idx.data
    const c = summary.counts
    let pairs = 0, shor = 0
    for (const p of summary.projects) {
      let exposed = false
      for (const [i, m] of p.e) {
        if (!(m & PRODUCTION)) continue
        pairs++
        if (summary.algorithms[i].quantum === 'vulnerable_shor') exposed = true
      }
      if (exposed) shor++
    }
    const lensHits = (id: string) => Object.values(summary.lenses.find((l) => l.id === id)?.nodes ?? {}).reduce((s, v) => s + (v?.length ?? 0), 0)
    const recall = method.data?.bench?.tracks['T2+T3 source (confirmed)']?.total.recall
    const scored = [...idx.data.scores.values()].filter((s) => s.status === 'scored').length
    const m: Record<string, string> = {
      home: num(c.projects),
      guide: idx.data.projectById.get('ethereum')?.name ?? '—',
      glossary: glossary.data ? num(glossary.data.length) : '—',
      directory: `${num(idx.data.categories.length)} × ${num(summary.taxonomy.purposes.length)}`,
      scores: num(scored),
      'single-points': num(summary.single_points.length),
      contribute: '4',
      atlas: `${num(c.projects + c.libraries + c.primitives)}`,
      matrix: `${num(c.projects)} × ${num(c.primitives)}`,
      flow: num(pairs),
      projects: num(c.projects),
      primitives: num(summary.algorithms.filter((a) => a.projects).length),
      libraries: num(c.libraries),
      quantum: `${num(shor)} / ${num(c.projects)}`,
      'ai-math': num(lensHits('ai_math_watch')),
      shared: num(lensHits('single_point_libs')),
      gaps: num(lensHits('claim_vs_code_gap')),
      lenses: num(summary.lenses.length),
      onchain: num(c.onchain_targets),
      method: recall != null ? pct(recall) : '—',
      data: 'DuckDB · SQLite',
    }
    return { c, m, date: summary.generated_at.slice(0, 10) }
  }, [idx.data, method.data, glossary.data, num, pct])

  if (!metrics) return <Loading error={idx.error} />
  const { c, m } = metrics
  return (
    <>
      <section className="hero">
        <div className="hero-gl" aria-hidden="true">
          <div className="hero-atlas-stage">
            <div className="hero-atlas-emblem"><GccEmblem /></div>
            <Suspense fallback={null}><HeroAtlas /></Suspense>
          </div>
        </div>
        <div className="hero-fade" aria-hidden="true" />
        <div className="hero-inner">
          <motion.span className="kicker" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>{t('hero.kicker')}</motion.span>
          <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}>{t('hero.title')}</motion.h1>
          <motion.p className="lede" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.12 }}>{t('hero.lede')}</motion.p>
          <motion.div className="cta" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.22 }}>
            <a className="btn primary lg" href={href(lang, 'atlas')}>{t('hero.atlas')} <span className="arrow">→</span></a>
            <button className="btn lg ghost-search" onClick={() => setSearchOpen(true)}>
              <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M11 11l3.5 3.5" stroke="currentColor" strokeWidth="1.5" /></svg>
              {t('hero.search')}<kbd>/</kbd>
            </button>
          </motion.div>
          <StatStrip items={[
            [c.projects, t('stat.projects')], [c.repos, t('stat.repos')], [c.libraries, t('stat.libraries')],
            [c.primitives, t('stat.primitives')], [c.code_findings, t('stat.code')], [c.dependencies, t('stat.deps')],
          ]} />
        </div>
      </section>

      <div className="page">
        <section className="section first">
          <div className="entry-grid">
            {(['find', 'risk', 'join'] as const).map((k, i) => (
              <Reveal key={k} delay={i * 0.06}>
                <a className={`entry-card entry-${k}`} href={href(lang, k === 'find' ? 'directory' : k === 'risk' ? 'scores' : 'contribute')}>
                  <span className="mono accent small">{String(i + 1).padStart(2, '0')}</span>
                  <span className="entry-title">{t(`home.${k}`)}<span className="arrow">→</span></span>
                  <span className="muted small">{t(`home.${k}.d`)}</span>
                </a>
              </Reveal>
            ))}
          </div>
        </section>

        <section className="section">
          <div className="section-head">
            <div><span className="kicker">{t('page.scores')}</span><h2>{t('home.grades')}</h2><p>{t('home.grades.d')}</p></div>
            <a className="btn" href={href(lang, 'scores')}>{t('page.scores')} <span className="arrow">→</span></a>
          </div>
          <div className="chart-card"><GradeByCategory idx={idx.data!} height={80 + idx.data!.categories.length * 30} /></div>
        </section>

        <section className="section">
          <div className="section-head">
            <div><span className="kicker">{t('home.directory')}</span><h2>{t('home.directory.d')}</h2></div>
            <span className="faint mono small">{t('home.release')} · {metrics.date}</span>
          </div>
          <div className="directory">
            {GROUPS.map((g, gi) => (
              <Reveal key={g.key} delay={gi * 0.06} className="dir-col">
                <h3 className="dir-group"><span className="mono accent">{String(gi + 1).padStart(2, '0')}</span>{t(g.key)}</h3>
                <ul>
                  {g.pages.map((pg) => (
                    <li key={pg.key}>
                      <a className="dir-link" href={href(lang, pg.page, pg.id)}>
                        <span className="dir-title">{t(pg.title)}<span className="arrow">→</span></span>
                        <span className="dir-desc">{t(pg.desc)}</span>
                        <span className="dir-metric mono">{m[pg.key]}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </Reveal>
            ))}
          </div>
        </section>

        <section className="section">
          <div className="rings-explainer">
            <Reveal>
              <span className="kicker">{t('page.atlas')}</span>
              <h2>{t('home.layers')}</h2>
              <p className="lede">{t('home.layers.d')}</p>
              <EvidenceLegend />
              <a className="btn" href={href(lang, 'atlas')} style={{ marginTop: 24 }}>{t('hero.atlas')} <span className="arrow">→</span></a>
            </Reveal>
            <Reveal delay={0.1}>
              <svg className="rings-svg" viewBox="-210 -210 420 420" role="img" aria-label={t('home.layers')}>
                {[{ r: 38, k: 'family' }, { r: 92, k: 'primitive' }, { r: 146, k: 'library' }, { r: 196, k: 'project' }].map((ring, i) => (
                  <g key={ring.k} className={`ring-g r${i}`}>
                    <circle r={ring.r} className="ring-line" />
                    {Array.from({ length: 6 + i * 6 }, (_, j) => {
                      const a = (j / (6 + i * 6)) * Math.PI * 2 + i
                      return <circle key={j} cx={Math.cos(a) * ring.r} cy={Math.sin(a) * ring.r} r={i === 0 ? 6 : 4 - i * 0.6} className={`ring-dot d${i}`} />
                    })}
                    <text y={-ring.r - 6} className="ring-text">{t(`layer.${ring.k}`)}</text>
                  </g>
                ))}
              </svg>
            </Reveal>
          </div>
        </section>
      </div>
    </>
  )
}
