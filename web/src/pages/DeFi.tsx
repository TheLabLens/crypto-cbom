import { TrackListPage } from '../components/TrackListPage'
import { useTrackColumns } from '../components/trackColumns'
import { useT } from '../i18n'
import { href } from '../router'
import { useStore } from '../store'

export default function DeFi() {
  const { t, lang } = useT()
  const mode = useStore((s) => s.mode)
  const { grade, primitives, qs, coverage, evidence, csv, primitiveField, scores } = useTrackColumns()
  const applications = href(lang, 'applications')
  return <TrackListPage track="defi" description={() => t(`defi.${mode}`)} nameHeader={t('defi.name')}
    lastMetric={<section className="track-app">
      <h2>{t('page.applications')}</h2>
      <a href={applications}>{t('defi.aave')} <span aria-hidden="true">→</span></a>
      <span className="muted">{t('defi.dependencies')}</span>
    </section>}
    nameBadge={({ p }) => p.id === 'aave-v3' && <a className="track-badge" href={applications}
      onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>{t('defi.badge')}</a>}
    columns={[grade, primitives(t('track.core')), qs, coverage('onchain', 'contracts'), evidence]}
    csv={csv(primitiveField, ...scores('q', 's'), [t('stat.onchain'), ({ p }) => p.onchain],
      [t('purpose.contracts'), ({ purposes }) => purposes.contracts ?? 0])} />
}
