import { TrackListPage } from '../components/TrackListPage'
import { useTrackColumns } from '../components/trackColumns'
import { useT } from '../i18n'
import { useStore } from '../store'

export default function Bridges() {
  const { t, num } = useT()
  const mode = useStore((s) => s.mode)
  const { grade, primitives, quantum, coverage, evidence, csv, primitiveField } = useTrackColumns()
  return <TrackListPage track="bridges" description={() => t(`bridges.${mode}`)} nameHeader={t('bridges.name')}
    columns={[
      grade, primitives(t('bridges.proof')), quantum, coverage('contracts', 'service', 'onchain'),
      { key: 'alone', header: t('track.alone'), width: 'minmax(70px, .72fr)',
        sort: ({ alone }) => alone ?? -1,
        render: ({ alone }) => <span className="num">{alone == null ? t('track.unavailable') : num(alone)}</span> },
      evidence,
    ]} csv={csv(primitiveField, [t('track.surface'), ({ s }) => s?.qSurface], [t('track.watch'), ({ ai }) => ai],
      [t('purpose.contracts'), ({ purposes }) => purposes.contracts ?? 0], [t('purpose.service'), ({ purposes }) => purposes.service ?? 0],
      [t('stat.onchain'), ({ p }) => p.onchain], [t('track.alone'), ({ alone }) => alone])} />
}
