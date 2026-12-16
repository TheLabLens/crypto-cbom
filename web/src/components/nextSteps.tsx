import type { Indexed, ProjectScore } from '../data'
import { useT } from '../i18n'
import { suggestions, type Suggestion } from '../lib/actions'
import { intakeUrl } from '../nav'
import { href } from '../router'
import { Panel } from './Panel'
import { MiniBar } from './viz'

const DIM_COLOR: Record<string, string> = { q: 'var(--q-shor)', s: 'var(--ev-dep)', f: 'var(--ev-search)' }

/** "What would improve this" and "Help us check" as ruled rows in one panel (design §5.13). */
export function NextSteps({ score, idx, projectId }: { score: ProjectScore | null; idx: Indexed; projectId: string }) {
  const { t, lang } = useT()
  const { improve, check } = score ? suggestions(score, idx, lang === 'zh' ? '、' : ', ') : { improve: [], check: [] }
  const unscored = !score || score.status === 'unscored'
  const text = (s: Suggestion) => t(s.text, { ...s.vars, ...(s.vars.zone != null ? { zone: s.vars.zone ? t(`purpose.${s.vars.zone}`) : '' } : {}) })
  const link = (s: Suggestion) => {
    if (!s.link) return null
    if (s.link.kind === 'intake') return <a href={intakeUrl(s.link.form, projectId)} target="_blank" rel="noopener noreferrer">{t('act.open')} ↗</a>
    const label = s.link.kind === 'primitive' ? idx.algoById.get(s.link.id)?.name ?? s.link.id : t('kind.library')
    return <a href={href(lang, s.link.kind, s.link.id)}>{label} →</a>
  }
  const dim = (s: Suggestion) => s.code.split('.')[0]
  return (
    <Panel flush testid="next-steps" className="next-steps">
      <div className="steps-group">
        <h3 className="steps-head">{t('act.improve')}</h3>
        {score?.scope === 'sdk_only' && <p className="faint small">{t('scope.sdk_only.d')}</p>}
        {unscored ? <p className="faint">{t('status.unscored')}</p> : improve.length ? (
          <ol className="steps-list">
            {improve.map((s, i) => {
              const d = dim(s)
              return (
                <li key={`${s.code}${i}`} className="step-row">
                  <span className="step-i mono">{i + 1}</span>
                  <span className="step-text">{text(s)}</span>
                  <span className="step-dim">{DIM_COLOR[d] ? t(`dim.${d}`) : ''}</span>
                  <span className="step-delta">
                    {score && <MiniBar value={s.delta} max={score.r} color={DIM_COLOR[d] ?? 'var(--accent)'} format={(v) => `+${v.toFixed(1)}`} />}
                  </span>
                  <span className="step-link small">{link(s)}</span>
                </li>
              )
            })}
          </ol>
        ) : <p className="faint">{t('act.none')}</p>}
      </div>
      <div className="steps-group">
        <h3 className="steps-head">{t('act.check')}</h3>
        {check.length ? (
          <ul className="steps-list check">
            {check.map((s, i) => (
              <li key={`${s.code}${i}`} className="step-row">
                <span className="step-i mono">{i + 1}</span>
                <span className="step-text">{text(s)}</span>
                <span className="step-link small">{link(s)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="faint">{t('act.checkNone')}</p>}
      </div>
      <p className="faint small next-note">{t('act.note')}</p>
    </Panel>
  )
}
