import { ProjectLogo } from '../components/ProjectLogo'
import { useState } from 'react'
import * as RTabs from '@radix-ui/react-tabs'
import { AnimatePresence, motion } from 'motion/react'
import { Dimensions, Explanations, GradePanel, PurposePrimitives, SinglePointSankey } from '../components/report'
import { Loading, useAsync } from '../components/ui'
import { Panel } from '../components/Panel'
import { loadIndexed, loadProject } from '../data'
import { useT } from '../i18n'
import { href } from '../router'

const EXAMPLE = 'ethereum'
const STEPS = ['grade', 'explain', 'dims', 'purposes', 'single'] as const

/** A real report read in five steps; every step shows the live report-card component for the example project. */
export default function Guide() {
  const idx = useAsync(loadIndexed, [])
  const d = useAsync(() => loadProject(EXAMPLE), [])
  const { t, lang } = useT()
  const [step, setStep] = useState<(typeof STEPS)[number]>('grade')
  if (!idx.data || !d.data) return <Loading error={idx.error ?? d.error} />
  const i = STEPS.indexOf(step)
  const name = d.data.project.name
  const score = d.data.score
  const stage = {
    grade: <GradePanel score={score} />,
    explain: <Explanations score={score} />,
    dims: score ? <Dimensions score={score} grading={idx.data.summary.grading} idx={idx.data} /> : null,
    purposes: <PurposePrimitives d={d.data} idx={idx.data} />,
    single: <SinglePointSankey score={score} idx={idx.data} />,
  }[step]
  return (
    <>
      <div className="method-example">
        <p className="muted">{t('gd.lede', { name })}</p>
        <a className="btn" href={href(lang, 'project', EXAMPLE)}>
          <ProjectLogo id={EXAMPLE} name={name} size={18} />{t('gd.full', { name })} <span className="arrow">→</span>
        </a>
      </div>
      <RTabs.Root className="guide" orientation="vertical" value={step} onValueChange={(v) => setStep(v as typeof step)}>
        <RTabs.List className="guide-steps" aria-label={t('page.guide')}>
          {STEPS.map((s, n) => (
            <RTabs.Trigger key={s} value={s} className="guide-step">
              <span className="guide-num mono">{n + 1}</span>
              <span><span className="guide-step-title">{t(`gd.${s}`)}</span><span className="faint small">{t(`gd.${s}.q`)}</span></span>
            </RTabs.Trigger>
          ))}
        </RTabs.List>
        {STEPS.map((s) => (
          <RTabs.Content key={s} value={s} className="guide-panel">
            <div className="guide-text">
              <span className="kicker">{t('gd.step', { n: i + 1, total: STEPS.length })}</span>
              <h2>{t(`gd.${s}`)}</h2>
              <p className="lede">{t(`gd.${s}.d`)}</p>
              <ul className="guide-tips">{[1, 2].map((k) => <li key={k}>{t(`gd.${s}.${k}`)}</li>)}</ul>
            </div>
            <AnimatePresence mode="wait">
              <motion.div key={s} className="guide-stage-anim" initial={{ opacity: 0, scale: 0.985 }} animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }} transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}>
                <Panel className="guide-stage" kicker={t('gd.live', { name })}>{stage}</Panel>
              </motion.div>
            </AnimatePresence>
            <div className="guide-nav">
              <button className="btn" disabled={i === 0} onClick={() => setStep(STEPS[i - 1])}>← {t('gd.prev')}</button>
              {i < STEPS.length - 1
                ? <button className="btn primary" onClick={() => setStep(STEPS[i + 1])}>{t('gd.next')} <span className="arrow">→</span></button>
                : <a className="btn primary" href={href(lang, 'project', EXAMPLE)}>
                    <ProjectLogo id={EXAMPLE} name={name} size={18} />{t('gd.full', { name })} <span className="arrow">→</span>
                  </a>}
            </div>
          </RTabs.Content>
        ))}
      </RTabs.Root>
    </>
  )
}
