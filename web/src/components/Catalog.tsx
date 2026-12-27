import { useMemo } from 'react'
import { loadAtlas, loadIndexed, loadLibs, loadLibVersions, type Algorithm } from '../data'
import { useT } from '../i18n'
import { singlePointIndex } from '../lib/catalog'
import { intakeUrlWith } from '../nav'
import { href } from '../router'
import { Icon } from './Icons'
import { RiskTag } from './Metrics'
import { useAsync } from './ui'
import './catalog.css'

export function useCatalog() {
  const idx = useAsync(loadIndexed, [])
  const libs = useAsync(loadLibs, [])
  const versions = useAsync(loadLibVersions, [])
  const singles = useMemo(() => singlePointIndex(idx.data?.summary.single_points ?? [], versions.data), [idx.data, versions.data])
  return { data: idx.data, libs: libs.data, error: idx.error ?? libs.error, versions, singles }
}

export function SinglePointTag({ count }: { count: number }) {
  const { t, num } = useT()
  return count ? <RiskTag kind="single_point" label={t(count === 1 ? 'cat.singleOne' : 'cat.singleCount', { n: num(count) })} />
    : <span className="faint">—</span>
}

export const quantumKeys = {
  vulnerable_shor: 'q.vulnerable_shor', vulnerable_grover: 'metric.grover',
  quantum_safe: 'q.quantum_safe', unknown: 'cat.unknown',
} as const

export function MathTag({ algo }: { algo: Algorithm }) {
  const { t } = useT()
  const status = algo.ai_math_status
  if (!status || status === 'unassessed') return <span className="faint">—</span>
  return <RiskTag kind={status} label={t(status === 'conservative_baseline' ? 'cat.baseline' : `ai.${status}`)} />
}

export function CatalogSearch({ label, query, onChange }: { label: string; query: string; onChange: (s: string) => void }) {
  return <label className="cat-search"><Icon name="search" />
    <input type="search" className="k-input" aria-label={label} placeholder={label} value={query} onChange={e => onChange(e.target.value)} />
  </label>
}

type Target = { kind: 'library' | 'primitive'; id: string }

function AtlasLink({ kind, id }: Target) {
  const { lang, t } = useT()
  return <a className="btn primary" href={href(lang, 'atlas', '', { focus: `${kind}:${id}` })}><Icon name="atlas" />{t('p.inAtlas')}</a>
}

// Exports omit disconnected nodes. Check the atlas only for entries without known users.
function CheckAtlas({ kind, id }: Target) {
  const { t } = useT()
  const { data, error } = useAsync(loadAtlas, [])
  if (error || data?.nodes.some(([type, key]) => type === (kind === 'library' ? 2 : 1) && key === id)) {
    return <AtlasLink kind={kind} id={id} />
  }
  return <span className="cat-unavailable"><Icon name="atlas" />{t(data ? 'cat.noNode' : 'common.loading')}</span>
}

export function DetailActions({ kind, id, hasUsers }: Target & { hasUsers: boolean }) {
  const { t, lang } = useT()
  return <div className="head-actions">
    {hasUsers ? <AtlasLink kind={kind} id={id} /> : <CheckAtlas kind={kind} id={id} />}
    <a className="btn" href={intakeUrlWith('mapping', { target_id: id })} target="_blank" rel="noopener noreferrer">{t('cat.fix')} <Icon name="external" /></a>
    {kind === 'library' && hasUsers && <a className="btn" href={href(lang, 'builders', '', { tab: 'impact', lib: id })}><Icon name="builders" />{t('bld.blastBtn')}</a>}
    {kind === 'library' && <a className="btn" href={intakeUrlWith('security', { affected: id })} target="_blank" rel="noopener noreferrer">{t('lib.security')} <Icon name="external" /></a>}
  </div>
}
