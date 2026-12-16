import { PageHead, Reveal, Section } from '../components/ui'
import { useT } from '../i18n'
import { intakeUrl, LEADS_URL, REPO } from '../nav'

const KINDS = ['project', 'dependency', 'security', 'mapping'] as const
const STEPS = [1, 2, 3, 4, 5]

/** Four lead types, each opening its GitHub Issue form; then how a lead is reviewed (CONTRIBUTING.md). */
export default function ContributePage() {
  const { t } = useT()
  return (
    <div className="page">
      <PageHead kicker={t('nav.participate')} title={t('page.contribute')} lede={t('ct.lede')}>
        <div className="head-actions">
          <a className="btn primary" href={LEADS_URL} target="_blank" rel="noopener noreferrer" data-testid="lead-tracker">{t('ct.follow')} <span className="arrow">↗</span></a>
          <a className="btn" href={`${REPO}/blob/main/CONTRIBUTING.md`}>{t('ct.guide')} <span className="arrow">↗</span></a>
          <a className="btn" href={`${REPO}/blob/main/SECURITY.md`}>{t('ct.securityPolicy')} <span className="arrow">↗</span></a>
        </div>
      </PageHead>
      <div className="lead-grid">
        {KINDS.map((k, i) => (
          <Reveal key={k} delay={i * 0.06}>
            <article className={`lead-card lead-${k}`}>
              <span className="mono accent small">{String(i + 1).padStart(2, '0')}</span>
              <h2>{t(`ct.${k}`)}</h2>
              <p className="muted">{t(`ct.${k}.d`)}</p>
              <h3 className="tag">{t('ct.what')}</h3>
              <ul className="lead-list">{[1, 2, 3].map((n) => <li key={n}>{t(`ct.${k}.${n}`)}</li>)}</ul>
              <p className="faint small">{t(`ct.${k}.where`)}</p>
              <a className="btn primary" href={intakeUrl(k)} target="_blank" rel="noopener noreferrer">{t('ct.open')} <span className="arrow">↗</span></a>
            </article>
          </Reveal>
        ))}
      </div>
      <p className="notice">{t('ct.private')}</p>
      <Section kicker={t('ct.k.review')} title={t('ct.review')} lede={t('ct.review.d')}>
        <ol className="review-steps">
          {STEPS.map((n) => (
            <li key={n}><span className="mono accent">{n}</span><div><h3>{t(`ct.step${n}`)}</h3><p className="muted small">{t(`ct.step${n}.d`)}</p></div></li>
          ))}
        </ol>
      </Section>
      <Section kicker={t('ct.k.licence')} title={t('ct.licence')}><p className="muted">{t('ct.licence.d')}</p></Section>
    </div>
  )
}
