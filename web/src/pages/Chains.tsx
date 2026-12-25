import { type Column } from '../components/DataTable'
import { EVIDENCE_LEVELS, EvidenceTicks, GradeBadge, RiskMicroBars, RiskTag, evidenceLevel } from '../components/Metrics'
import { TrackListPage } from '../components/TrackListPage'
import { chainPrimitives, isProofPrimitive, primitiveLabel, type TrackRow } from '../lib/track'
import { TRACKS } from '../nav'
import { useT } from '../i18n'
import { useStore } from '../store'

const tabs = TRACKS.chains.map((key) => ({ key, label: key, matches: ({ p }: TrackRow) => p.category === key }))
const dimensions = ['q', 's', 'f', 'c'] as const

function CorePrimitives({ row }: { row: TrackRow }) {
  const primitives = chainPrimitives(row)
  if (!primitives.length) return <span className="muted">—</span>
  return (
    <div className="track-pills">
      {primitives.slice(0, 3).map((a) => <span className="track-pill" key={a.id} title={a.name}>{primitiveLabel(a)}</span>)}
      {primitives.length > 3 && <span className="num" title={primitives.slice(3).map(primitiveLabel).join(', ')}>+{primitives.length - 3}</span>}
    </div>
  )
}

export default function Chains() {
  const { t, num } = useT()
  const mode = useStore((s) => s.mode)
  const columns: Column<TrackRow>[] = [
    { key: 'grade', header: t('track.grade'), width: 'minmax(118px, 0.95fr)',
      sort: ({ s }) => s && s.status !== 'unscored' ? s.r : -1,
      render: ({ s, grade }) => <GradeBadge grade={grade} risk={s?.status === 'unscored' ? undefined : s?.r} /> },
    { key: 'dims', header: t('track.dims'), width: 'minmax(174px, 1.35fr)',
      sortParts: dimensions.map((key) => ({
        key, label: key.toUpperCase(), title: t(`dim.${key}`),
        sort: ({ s }) => s && s.status !== 'unscored' ? s[key] : -1,
      })),
      render: ({ s }) => <RiskMicroBars score={s} /> },
    { key: 'primitives', header: t('track.core'), width: 'minmax(300px, 2.45fr)',
      sort: (row) => row.primitives.length, render: (row) => <CorePrimitives row={row} /> },
    { key: 'quantum', header: t('track.quantum'), width: 'minmax(186px, 1.5fr)',
      sort: ({ s }) => s?.qSurface ?? -1,
      render: ({ s, ai, sensitive, watch }) => (
        <div className="track-quantum">
          <span className="num" title={t('track.surface')}>{num(s?.qSurface)}</span>
          {ai && <span title={[...sensitive, ...watch].map(primitiveLabel).join(', ')}><RiskTag kind={ai} /></span>}
        </div>
      ) },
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
    { key: 'evidence', header: t('track.evidence'), width: 'minmax(106px, 0.85fr)',
      sort: ({ mask }) => evidenceLevel(mask), render: ({ mask, s }) => <EvidenceTicks mask={mask} scope={s?.scope} /> },
  ]
  return <TrackListPage track="chains" tabs={tabs} description={(tab) => t(`chains.${tab}.${mode}`)}
    filters={[{ key: 'proof', label: t('chains.proof'), matches: ({ primitives }) => primitives.some(isProofPrimitive) }]}
    nameHeader={t('chains.name')} columns={columns} csv={{
      head: ['id', 'name', 'type', 'grade', 'r', ...dimensions, 'primitives'].map((k) => t(`csv.${k}`))
        .concat(t('track.surface'), t('track.watch'), t('track.alone'), t('csv.repos'),
          t('purpose.node_client'), t('purpose.contracts'), t('track.evidence')),
      values: ({ p, grade, s, primitives, ai, alone, purposes, mask }) => [
        p.id, p.name, p.category, grade, ...(['r', ...dimensions] as const).map((k) => s?.status === 'unscored' ? null : s?.[k]),
        primitives.map((a) => a.id).join(' '), s?.qSurface, ai, alone, p.repos, purposes.node_client ?? 0, purposes.contracts ?? 0,
        EVIDENCE_LEVELS[evidenceLevel(mask)],
      ],
    }} />
}
