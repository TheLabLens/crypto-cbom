import { EV, topEvidence, type Grade, type ScoreView, type Scope } from '../data'
import { useT, type Key } from '../i18n'
import { Tip } from './kit'

export function GradeBadge({ grade, risk }: { grade: Grade | null; risk?: number }) {
  const { t } = useT()
  const label = grade ? t('grade.aria', { g: grade }) : t('grade.none')
  const r = risk?.toFixed(1)
  return (
    <span className="metric-grade" role="img" aria-label={r ? `${label} · ${t('tbl.risk')} ${r}` : label}
      style={{ ['--g' as string]: `var(--grade-${grade ?? 'none'})` }}>
      <b>{grade ?? t('grade.none')}</b>{r && <span>R {r}</span>}
    </span>
  )
}

const dimensions = [
  ['q', 'dim.q', '--q-shor'], ['s', 'dim.s', '--ev-dep'],
  ['f', 'metric.f', '--ev-search'], ['c', 'metric.c', '--accent'],
] as const

export function RiskMicroBars({ score, values = false, qsOnly = false }: { score?: ScoreView; values?: boolean; qsOnly?: boolean }) {
  const { t } = useT()
  if (!score || score.status === 'unscored') return <span title={t('status.unscored')}>{t('status.unscored.short')}</span>
  return (
    <span className="metric-bars">
      {(qsOnly ? dimensions.slice(0, 2) : dimensions).map(([key, name, color]) => {
        const label = `${key.toUpperCase()} · ${t(name)} ${score[key]} / 100`
        return (
          <Tip key={key} content={<span className="metric-tip"><strong>{label}</strong>{t(`dim.${key}.d`)}</span>}>
            <span role="img" tabIndex={0} aria-label={label}>
              {key.toUpperCase()}<i><i style={{ width: `${score[key]}%`, background: `var(${color})` }} /></i>
              {values && <span className="num">{score[key].toFixed(1)}</span>}
            </span>
          </Tip>
        )
      })}
    </span>
  )
}

// Only these four kinds advance the scale. Keep indirect hints distinct from confirmed source.
export const EVIDENCE_LEVELS = ['claim', 'dep', 'source', 'onchain'] as const
export function evidenceLevel(mask: number) {
  return EVIDENCE_LEVELS.reduce((best, key, i) => mask & EV[key] ? i : best, -1)
}

export function EvidenceTicks({ mask, scope, compact = false }: { mask: number; scope?: Scope; compact?: boolean }) {
  const { t } = useT()
  const level = evidenceLevel(mask)
  const kind = EVIDENCE_LEVELS[level] ?? topEvidence(mask)
  const sdk = scope === 'sdk_only'
  const label = [kind ? t(`ev.${kind}`) : t('metric.none'), sdk && t('scope.sdk_only')].filter(Boolean).join(' · ')
  const ticks = (
    <span className={`metric-ticks${sdk ? ' sdk' : ''}`} role="img" aria-label={label} tabIndex={compact ? undefined : 0}
      style={{ ['--tick' as string]: kind ? `var(--ev-${kind})` : 'var(--text-3)' }}>
      {EVIDENCE_LEVELS.map((key, i) => <i key={key} className={i <= level ? 'filled' : undefined} />)}
      {!compact && kind && level < 0 && <small>{t('metric.clue')}</small>}
    </span>
  )
  // A tile is already a button. Keep a single focus target and tooltip.
  if (compact) return ticks
  return <Tip content={<span className="metric-tip"><strong>{label}</strong>{kind && t(`ev.${kind}.d`)}{sdk && <span>{t('scope.sdk_only.d')}</span>}</span>}>{ticks}</Tip>
}

const tags = {
  vulnerable_shor: ['q.vulnerable_shor', '--q-shor'],
  vulnerable_grover: ['metric.grover', '--q-grover'],
  quantum_safe: ['q.quantum_safe', '--q-safe'],
  parameter_sensitive: ['metric.sensitive', '--ev-search'],
  exploratory_watch: ['metric.watch', '--ev-dep'],
  single_point: ['page.single-points', '--grade-E'],
  sdk_only: ['scope.sdk_only', '--text-2'],
} satisfies Record<string, [Key, string]>

const allTags = {
  ...tags,
  unknown: ['cat.unknown', '--q-unknown'],
  conservative_baseline: ['cat.baseline', '--text-2'],
} satisfies Record<string, [Key, string]>

export function RiskTag({ kind, label }: { kind: keyof typeof allTags; label?: string }) {
  const { t } = useT()
  const [key, color] = allTags[kind]
  return <span className={`chip metric-tag${kind === 'sdk_only' ? ' sdk' : ''}`} style={{ ['--c' as string]: `var(${color})` }}>{label ?? t(key)}</span>
}
