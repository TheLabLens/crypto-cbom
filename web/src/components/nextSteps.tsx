import type { Indexed, ProjectScore } from '../data'
import { useT } from '../i18n'
import { suggestions, type Suggestion } from '../lib/actions'
import { intakeUrl } from '../nav'
import { href } from '../router'

/** "What would improve this" and "Help us check" (design §6.2). */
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
  return (
    <div className="next-steps" data-testid="next-steps">
      <div>
        <h3 className="sub-h">{t('act.improve')}</h3>
        {score?.scope === 'sdk_only' && <p className="faint small">{t('scope.sdk_only.d')}</p>}
        {unscored ? <p className="faint">{t('status.unscored')}</p> : improve.length ? (
          <ol className="steps-list">
            {improve.map((s, i) => (
              <li key={`${s.code}${i}`}><span>{text(s)}</span> <span className="step-link small">{link(s)}</span></li>
            ))}
          </ol>
        ) : <p className="faint">{t('act.none')}</p>}
      </div>
      <div>
        <h3 className="sub-h">{t('act.check')}</h3>
        {check.length ? (
          <ul className="steps-list check">
            {check.map((s, i) => <li key={`${s.code}${i}`}><span>{text(s)}</span> <span className="step-link small">{link(s)}</span></li>)}
          </ul>
        ) : <p className="faint">{t('act.checkNone')}</p>}
      </div>
      <p className="faint small next-note">{t('act.note')}</p>
    </div>
  )
}
