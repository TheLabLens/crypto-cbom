import { RiskMicroBars } from '../components/Metrics'
import { TrackListPage } from '../components/TrackListPage'
import { useTrackColumns } from '../components/trackColumns'
import { isProofPrimitive, type TrackRow } from '../lib/track'
import { TRACKS } from '../nav'
import { useT } from '../i18n'
import { useStore } from '../store'

const tabs = TRACKS.chains.map((key) => ({ key, label: key, matches: ({ p }: TrackRow) => p.category === key }))
const dimensions = ['q', 's', 'f', 'c'] as const

export default function Chains() {
  const { t, num } = useT()
  const mode = useStore((s) => s.mode)
  const { grade, primitives, quantum, evidence, csv, scores, primitiveField } = useTrackColumns()
  return <TrackListPage track="chains" tabs={tabs} description={(tab) => t(`chains.${tab}.${mode}`)}
    filters={[{ key: 'proof', label: t('chains.proof'), matches: ({ primitives }) => primitives.some(isProofPrimitive) }]}
    nameHeader={t('chains.name')} columns={[
      grade,
      { key: 'dims', header: t('track.dims'), width: 'minmax(174px, 1.35fr)',
        sortParts: dimensions.map((key) => ({
          key, label: key.toUpperCase(), title: t(`dim.${key}`),
          sort: ({ s }) => s && s.status !== 'unscored' ? s[key] : -1,
        })),
        render: ({ s }) => <RiskMicroBars score={s} /> },
      primitives(t('track.core')), quantum,
      { key: 'coverage', header: '', width: 'minmax(148px, 1.18fr)',
        sortParts: [
          { key: 'alone', label: t('track.alone'), title: t('page.single-points'), sort: (row) => row.alone ?? -1 },
          { key: 'repos', label: t('tbl.repos'), sort: ({ p }) => p.repos },
        ],
        render: ({ p, purposes, alone }) => (
          <div className="track-coverage">
            <span className="num">{num(alone)} <span className="muted">/</span> {num(p.repos)}</span>
            {p.category === 'L2' && <small>{t('chains.coverage', { nodes: purposes.node_client ?? 0, contracts: purposes.contracts ?? 0 })}</small>}
          </div>
        ) },
      evidence,
    ]} csv={csv(...scores(...dimensions), primitiveField, [t('track.surface'), ({ s }) => s?.qSurface],
      [t('track.watch'), ({ ai }) => ai], [t('track.alone'), ({ alone }) => alone], [t('csv.repos'), ({ p }) => p.repos],
      [t('purpose.node_client'), ({ purposes }) => purposes.node_client ?? 0],
      [t('purpose.contracts'), ({ purposes }) => purposes.contracts ?? 0])} />
}
