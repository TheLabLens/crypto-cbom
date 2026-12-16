import { lazy, Suspense, useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { GccEmblem } from '../components/GccLogo'
import { GradeByCategory } from '../components/report'
import { Bars, EvidenceLegend, Notice, Reveal, StatStrip, useAsync, useMedia } from '../components/ui'
import { Panel } from '../components/Panel'
import { libName, loadIndexed } from '../data'
import { topShor, topSinglePoints } from '../lib/rollups'
import { useT } from '../i18n'
import { REPO } from '../nav'
import { href } from '../router'
import { useStore } from '../store'
import { AudienceIndex } from './Paths'

const HeroAtlas = lazy(() => import('./HeroAtlas'))
const QUICK = ['binance', 'coinbase', 'ethereum', 'solana', 'metamask', 'uniswap-v3']

/** Mounts the decorative hero atlas once the browser is idle, and never with reduced motion (design §5). */
function useDeferredHero() {
  const [ready, setReady] = useState(false)
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  useEffect(() => {
    if (reduced) return
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(() => setReady(true), { timeout: 2000 })
      return () => w.cancelIdleCallback?.(id)
    }
    const id = window.setTimeout(() => setReady(true), 600)
    return () => window.clearTimeout(id)
  }, [reduced])
  return { ready, reduced }
}

export function Home() {
  const idx = useAsync(loadIndexed, [])
  const { t, lang } = useT()
  const setSearchOpen = useStore((s) => s.setSearchOpen)
  const hero = useDeferredHero()
  const phone = useMedia('(max-width: 859px)')
  const c = idx.data?.summary.counts
  const quick = idx.data ? QUICK.filter((id) => idx.data!.projectById.has(id)) : []
  // Fixed-height body until the summary loads, so the glance panels do not shift (design §5.1).
  const placeholder = <div className="sp-placeholder" aria-hidden="true" />
  const go = (page: 'scores' | 'single-points' | 'quantum', label: string) => <a className="btn sm" href={href(lang, page)}>{label} <span className="arrow">→</span></a>
  const ringsSvg = (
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
  )
  return (
    <>
      <section className="hero">
        <div className="hero-gl" aria-hidden="true">
          <div className="hero-atlas-stage">
            <div className="hero-atlas-emblem"><GccEmblem /></div>
            {hero.ready ? <Suspense fallback={null}><HeroAtlas /></Suspense> : hero.reduced ? <div className="hero-static">{ringsSvg}</div> : null}
          </div>
        </div>
        <div className="hero-fade" aria-hidden="true" />
        <div className="hero-inner">
          <motion.span className="kicker" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>{t('hero.kicker')}</motion.span>
          <h1>{t('hero.title')}</h1>
          <motion.p className="lede" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.08 }}>{t('hero.lede')}</motion.p>
          <motion.div className="cta" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.14 }}>
            <button className="btn primary lg" data-testid="hero-search" onClick={() => setSearchOpen(true)}>
              <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M11 11l3.5 3.5" stroke="currentColor" strokeWidth="1.5" /></svg>
              {t('hero.lookup')}<kbd>/</kbd>
            </button>
            <a className="btn lg" href={href(lang, 'for')}>{t('hero.paths')} <span className="arrow">→</span></a>
          </motion.div>
          <a className="hero-atlas-link small" href={href(lang, 'atlas')}>{t('hero.atlasLink')} <span className="arrow">→</span></a>
          <StatStrip size="lg" items={[
            [c?.projects ?? null, t('stat.projects')], [c?.repos ?? null, t('stat.repos')], [c?.libraries ?? null, t('stat.libraries')],
            [c?.primitives ?? null, t('stat.primitives')], [c?.code_findings ?? null, t('stat.code')], [c?.dependencies ?? null, t('stat.deps')],
          ]} />
        </div>
      </section>
      <div className="page">
        <section className="section first" id="audiences">
          <div className="section-head"><div><span className="kicker">{t('nav.paths')}</span><h2>{t('home.aud')}</h2><p>{t('home.aud.d')}</p></div></div>
          <AudienceIndex />
        </section>
        {idx.error && <Notice>{t('common.error')}: {idx.error.message}</Notice>}
        <section className="section quick-pick">
          <h2 className="sub-h">{t('home.quick')}</h2>
          <div className="chip-row quick-chips">
            {idx.data ? quick.map((id) => (
              <a key={id} className="chip quick-chip" style={{ ['--c' as string]: 'var(--accent)' }} href={href(lang, 'project', id)} data-testid={`quick-${id}`}>{idx.data!.projectById.get(id)!.name}</a>
            )) : <span className="chip-ph" aria-hidden="true" />}
          </div>
        </section>
        <section className="section">
          <div className="section-head"><div><span className="kicker">{t('page.scores')}</span><h2>{t('home.glance')}</h2></div></div>
          <div className="glance-grid">
            <Panel title={t('home.grades')} lede={t('home.grades.d')} actions={go('scores', t('page.scores'))}>
              {idx.data ? <GradeByCategory idx={idx.data} height={80 + idx.data.categories.length * (phone ? 24 : 30)} /> : placeholder}
            </Panel>
            <Panel title={t('home.glance.sp')} lede={t('home.glance.sp.d')} actions={go('single-points', t('page.single-points'))}>
              {idx.data ? <Bars rows={topSinglePoints(idx.data, 8).map((r) => ({
                key: r.lib, label: libName(r.lib), sub: r.lib.match(/^pkg:([^/]+)\//)?.[1], value: r.n, color: 'var(--ev-dep)', href: href(lang, 'library', r.lib),
              }))} /> : placeholder}
            </Panel>
            <Panel title={t('home.glance.shor')} lede={t('home.glance.shor.d')} actions={go('quantum', t('page.quantum'))}>
              {idx.data ? <Bars rows={topShor(idx.data, 8).map((a) => ({
                key: a.id, label: a.name, value: a.projects, color: 'var(--q-shor)', href: href(lang, 'primitive', a.id),
              }))} /> : placeholder}
            </Panel>
          </div>
        </section>
        <section className="section">
          <div className="section-head"><div><span className="kicker">{t('page.data')}</span><h2>{t('home.use')}</h2><p>{t('home.use.d')}</p></div></div>
          <Panel flush testid="data-access">
            <table className="table access-table">
              <thead><tr><th>{t('home.access.col.name')}</th><th>{t('home.access.col.what')}</th><th>{t('home.access.col.how')}</th><th className="r">{t('home.access.col.action')}</th></tr></thead>
              <tbody>
                <tr>
                  <td className="cell-strong">{t('home.access.mcp')}</td>
                  <td className="muted">{t('home.access.mcp.d')}</td>
                  <td className="mono small">cbom mcp</td>
                  <td className="r"><a className="btn sm" href={href(lang, 'data', '', { section: 'mcp' })}>{t('home.access.mcp.go')} <span className="arrow">→</span></a></td>
                </tr>
                <tr>
                  <td className="cell-strong">{t('home.access.db')}</td>
                  <td className="muted">{t('home.access.db.d')}</td>
                  <td className="mono small">cbom db download</td>
                  <td className="r"><a className="btn sm" href={`${REPO}/releases`} target="_blank" rel="noopener noreferrer">{t('home.access.db.go')} <span className="arrow">↗</span></a></td>
                </tr>
                <tr>
                  <td className="cell-strong">{t('home.access.csv')}</td>
                  <td className="muted">{t('home.access.csv.d')}</td>
                  <td className="small">{t('home.access.csv.how')}</td>
                  <td className="r"><a className="btn sm" href={href(lang, 'projects')}>{t('page.projects')} <span className="arrow">→</span></a></td>
                </tr>
              </tbody>
            </table>
          </Panel>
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
            <Reveal delay={0.1}>{ringsSvg}</Reveal>
          </div>
        </section>
      </div>
    </>
  )
}
