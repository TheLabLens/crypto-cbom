import { RiskTag } from '../components/Metrics'
import { TrackListPage } from '../components/TrackListPage'
import { useTrackColumns } from '../components/trackColumns'
import { useT } from '../i18n'
import { walletForms, walletScope, type TrackRow } from '../lib/track'
import { useStore } from '../store'

const forms = ({ tags }: TrackRow) => walletForms.filter((key) => tags.includes(key))

export default function Wallets() {
  const { t } = useT()
  const mode = useStore((s) => s.mode)
  const { grade, primitives, qs, evidence, csv, primitiveField, scores } = useTrackColumns()
  return <TrackListPage track="wallets" description={() => t(`wallets.${mode}`)} nameHeader={t('wallets.name')}
    nameBadge={(row) => forms(row).map((key) => <small key={key} title={t(`tag.${key}`)}>{t(`wallets.${key}`)}</small>)}
    columns={[
      grade, primitives(t('wallets.keys')), qs,
      { key: 'scope', header: t('wallets.scope'), width: 'minmax(155px, 1.3fr)',
        sort: walletScope, render: (row) => walletScope(row) === 'scope.sdk_only'
          ? <RiskTag kind="sdk_only" /> : t(walletScope(row)) },
      evidence,
    ]} csv={csv([t('wallets.form'), (row) => forms(row).join(' ')], primitiveField, ...scores('q', 's'),
      [t('wallets.scope'), (row) => t(walletScope(row))])} />
}
