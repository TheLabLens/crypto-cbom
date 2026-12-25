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
      { key: 'libraries', header: '', width: 'minmax(154px, 1.2fr)',
        sortParts: [
          { key: 'alone', label: t('track.alone'), sort: ({ alone }) => alone ?? -1 },
          { key: evidence.key, label: t('track.evidence'), sort: evidence.sort },
        ],
        render: (row) => <div className="track-pair">
          <span className="num">{row.alone == null ? t('track.unavailable') : num(row.alone)}</span>
          {evidence.render(row)}
        </div> },
    ]} csv={csv(primitiveField, [t('track.surface'), ({ s }) => s?.qSurface], [t('track.watch'), ({ ai }) => ai],
      [t('purpose.contracts'), ({ purposes }) => purposes.contracts ?? 0], [t('purpose.service'), ({ purposes }) => purposes.service ?? 0],
      [t('stat.onchain'), ({ p }) => p.onchain], [t('track.alone'), ({ alone }) => alone])} />
}
