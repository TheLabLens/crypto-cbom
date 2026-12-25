import { ComparisonGrid } from '../components/ComparisonGrid'
import { PageHead, Section } from '../components/ui'
import { href } from '../router'
import { useT } from '../i18n'
import { intakeUrl, LEADS_URL, REPO } from '../nav'

const KINDS = ['project', 'dependency', 'security', 'mapping'] as const
const STEPS = [1, 2, 3, 4, 5]

/** Four lead types, each opening its GitHub Issue form; then how a lead is reviewed (CONTRIBUTING.md). */
export default function ContributePage() {
  const { t, lang } = useT()
  return (
    <div className="page">
      <PageHead kicker={t('nav.participate')} title={t('page.contribute')} lede={t('ct.lede')}>
        <div className="head-actions">
          <a className="btn primary" href={LEADS_URL} target="_blank" rel="noopener noreferrer" data-testid="lead-tracker">{t('ct.follow')} <span className="arrow">↗</span></a>
          <a className="btn" href={`${REPO}/blob/main/CONTRIBUTING.md`}>{t('ct.guide')} <span className="arrow">↗</span></a>
          <a className="btn" href={`${REPO}/blob/main/SECURITY.md`}>{t('ct.securityPolicy')} <span className="arrow">↗</span></a>
          <a className="btn" href={href(lang, 'data')}>{t('page.data')} →</a>
        </div>
      </PageHead>
      <ComparisonGrid className="lead-types" narrow="tabs" labelWidth={128}
        columns={KINDS.map((k, i) => {
          const open = <a className="btn primary sm" href={intakeUrl(k)} target="_blank" rel="noopener noreferrer">{t('ct.open')} <span className="arrow">↗</span></a>
          return {
            key: k, title: t(`ct.${k}`), actions: <div className="lead-open">{open}</div>,
            head: <div className="lead-head"><h2><span className="mono accent small">{String(i + 1).padStart(2, '0')}</span>{t(`ct.${k}`)}</h2>{open}</div>,
          }
        })}
        rows={[
          { key: 'for', label: t('ct.row.for'), cell: (k) => <p className="lead-text">{t(`ct.${k}.d`)}</p> },
          { key: 'include', label: t('ct.row.include'), cell: (k) => <ul className="lead-list">{[1, 2, 3].map((n) => <li key={n}>{t(`ct.${k}.${n}`)}</li>)}</ul> },
          { key: 'where', label: t('ct.row.where'), cell: (k) => <p className="lead-text muted small">{t(`ct.${k}.where`)}</p> },
        ]} />
      <p className="notice lead-notice">{t('ct.private')}</p>
      <Section kicker={t('ct.k.review')} title={t('ct.review')} lede={t('ct.review.d')}>
        <ol className="review-steps">
          {STEPS.map((n) => (
            <li key={n}><span className="review-node mono" aria-hidden="true">{n}</span><div><h3>{t(`ct.step${n}`)}</h3><p className="muted small">{t(`ct.step${n}.d`)}</p></div></li>
          ))}
        </ol>
      </Section>
      <Section kicker={t('ct.k.licence')} title={t('ct.licence')}><p className="muted">{t('ct.licence.d')}</p></Section>
    </div>
  )
}
