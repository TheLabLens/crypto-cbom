import { useT } from '../i18n'
import type { Cell } from '../lib/csv'
import { focusedPrimitives, primitiveLabel, rankedPrimitives, type TrackRow } from '../lib/track'
import type { Column } from './DataTable'
import { EVIDENCE_LEVELS, EvidenceTicks, GradeBadge, RiskMicroBars, RiskTag, evidenceLevel } from './Metrics'

type TrackColumn = Column<TrackRow>
type CsvField = [string, (row: TrackRow) => Cell]

export function AiStatus({ row }: { row: TrackRow }) {
  const { t } = useT()
  if (!row.ai) return <RiskTag kind="unknown" label={row.primitives.length ? t('track.noWatch') : t('q.unknown')} />
  return <span className="track-ai" title={[...row.sensitive, ...row.watch].map(primitiveLabel).join(', ')}><RiskTag kind={row.ai} /></span>
}

export function useTrackColumns() {
  const { t, num } = useT()
  const grade: TrackColumn = {
    key: 'grade', header: t('track.grade'), width: 'minmax(100px, 0.9fr)',
    sort: ({ s }) => s && s.status !== 'unscored' ? s.r : -1,
    render: ({ s, grade }) => <GradeBadge grade={grade} risk={s?.status === 'unscored' ? undefined : s?.r} />,
  }
  const primitives = (header: string): TrackColumn => ({
    key: 'primitives', header, width: 'minmax(210px, 2.35fr)',
    sort: (row) => focusedPrimitives(row).length,
    render: (row) => {
      const items = rankedPrimitives(row)
      if (!items.length) return <span className="muted">{t('track.noMatch')}</span>
      return <div className="track-pills">
        {items.slice(0, 3).map((a) => <span className="track-pill" key={a.id} title={a.name}>{primitiveLabel(a)}</span>)}
        {items.length > 3 && <span className="num" title={items.slice(3).map(primitiveLabel).join(', ')}>+{items.length - 3}</span>}
      </div>
    },
  })
  const qs: TrackColumn = {
    key: 'qs', header: t('track.risk'), width: 'minmax(154px, 1.4fr)',
    sortParts: (['q', 's'] as const).map((key) => ({
      key, label: key.toUpperCase(), title: t(`dim.${key}`),
      sort: ({ s }) => s && s.status !== 'unscored' ? s[key] : -1,
    })),
    render: ({ s }) => <RiskMicroBars score={s} qsOnly values />,
  }
  const quantum: TrackColumn = {
    key: 'quantum', header: t('track.quantum'), width: 'minmax(154px, 1.45fr)',
    sort: ({ s }) => s?.qSurface ?? -1,
    render: (row) => <div className="track-quantum">
      <span className="num" title={t('track.surface')}>{row.s ? num(row.s.qSurface) : t('q.unknown')}</span>
      {row.ai && <AiStatus row={row} />}
    </div>,
  }
  const evidence = {
    key: 'evidence', header: t('track.evidence'), width: 'minmax(83px, 0.77fr)',
    sort: ({ mask }) => evidenceLevel(mask), render: ({ mask, s }) => <EvidenceTicks mask={mask} scope={s?.scope} />,
  } satisfies TrackColumn
  const coverage = (...keys: ('contracts' | 'service' | 'onchain')[]): TrackColumn => {
    const parts = keys.map((key) => ({
      key, label: key === 'onchain' ? t('track.targets') : t(`track.${key}`), title: t(`purpose.${key}`),
      sort: ({ p, purposes }: TrackRow) => key === 'onchain' ? p.onchain : purposes[key] ?? 0,
    }))
    return {
      key: 'coverage', header: '', width: keys.length === 3 ? 'minmax(220px, 1.8fr)' : 'minmax(150px, 1.35fr)',
      sortParts: parts,
      render: (row) => <span className="track-counts num" title={parts.map(({ label, sort }) => `${label} ${sort(row)}`).join(' · ')}>
        {parts.map(({ key, sort }) => <span key={key}>{num(sort(row))}</span>)}
      </span>,
    }
  }
  const scores = (...keys: ('q' | 's' | 'f' | 'c' | 'r')[]): CsvField[] => keys.map((k) =>
    [t(`csv.${k}`), ({ s }) => s?.status === 'unscored' ? null : s?.[k]])
  const csv = (...extra: CsvField[]) => {
    const fields: CsvField[] = [
      [t('csv.id'), ({ p }) => p.id], [t('csv.name'), ({ p }) => p.name], [t('csv.type'), ({ p }) => p.category],
      [t('csv.grade'), ({ grade }) => grade], ...scores('r'), ...extra,
      [t('track.evidence'), ({ mask }) => EVIDENCE_LEVELS[evidenceLevel(mask)]],
    ]
    return { head: fields.map(([label]) => label), values: (row: TrackRow) => fields.map(([, get]) => get(row)) }
  }
  const primitiveField: CsvField = [t('tbl.primitives'), (row) => focusedPrimitives(row).map((a) => a.id).join(' ')]
  return { grade, primitives, qs, quantum, evidence, coverage, csv, scores, primitiveField }
}
