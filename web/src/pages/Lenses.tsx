import { Loading, PageHead, Reveal, useAsync } from '../components/ui'
import { loadIndexed } from '../data'
import { useT } from '../i18n'
import { href } from '../router'

export default function LensesPage() {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, num } = useT()
  if (!data) return <Loading error={error} />
  return (
    <div className="page">
      <PageHead kicker={t('nav.risk')} title={t('page.lenses')} lede={t('page.lenses.d')} />
      <div className="lens-list">
        {data.summary.lenses.map((l, i) => {
          const total = Object.values(l.nodes).reduce((s, v) => s + (v?.length ?? 0), 0)
          return (
            <Reveal key={l.id} delay={i * 0.05}>
              <a className="lens-row" href={l.id === 'ai_math_watch' ? href(lang, 'ai-math') : href(lang, 'lens', l.id)} data-theme-tone={l.theme}>
                <span className="mono accent">{String(i + 1).padStart(2, '0')}</span>
                <span><span className="cell-strong">{l.title[lang]}</span><span className="muted small block">{l.description[lang]}</span></span>
                <span className="num">{t('lens.hits', { n: num(total) })}</span>
                <span className="arrow">→</span>
              </a>
            </Reveal>
          )
        })}
      </div>
    </div>
  )
}
