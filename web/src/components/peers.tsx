import { ProjectLogo } from './ProjectLogo'
import type { Indexed } from '../data'
import { useT } from '../i18n'
import { peerView } from '../lib/peers'
import { href } from '../router'

/** Rank among scored projects of the same type, with every peer as a dot on a 0–100 risk line (design §6.1). */
export function PeerStrip({ idx, projectId }: { idx: Indexed; projectId: string }) {
  const { t, lang, category } = useT()
  const p = idx.projectById.get(projectId)
  if (!p) return null
  const v = peerView(idx, projectId)
  const self = idx.scores.get(projectId)
  const type = category(p.category)
  const others = v.points.filter((x) => !x.self).length
  const name = (id: string) => idx.projectById.get(id)?.name ?? id
  const sentence = v.rank != null
    ? t('peer.rank', { n: v.n, type, rank: v.rank })
    : t('peer.unranked', { status: t(self ? `status.${self.status}.short` : 'status.unscored.short') })
  const x = (r: number) => `${Math.min(97, Math.max(3, r))}%`
  return (
    <div className="peer-strip" data-testid="peer-strip">
      <p className="peer-text project-heading"><ProjectLogo id={projectId} name={p.name} size={16} />{sentence}</p>
      {others === 0 ? <p className="faint small">{t('peer.alone')}</p> : (
        <>
          <svg className="peer-line" width="100%" height="32" role="img"
            aria-label={v.points.map((pt) => `${name(pt.id)} ${pt.grade ?? '?'} ${pt.r.toFixed(1)}`).join(', ')}>
            <line x1="3%" x2="97%" y1="16" y2="16" className="peer-axis" />
            {v.points.filter((pt) => !pt.self).map((pt) => (
              <circle key={pt.id} cx={x(pt.r)} cy="16" r="5" style={{ fill: `var(--grade-${pt.grade ?? 'none'})` }} className="peer-dot">
                <title>{t('peer.dot', { name: name(pt.id), grade: pt.grade ?? '?', r: pt.r.toFixed(1) })}</title>
              </circle>
            ))}
            {v.points.filter((pt) => pt.self).map((pt) => (
              <g key="self">
                <circle cx={x(pt.r)} cy="16" r="11" className="peer-self-ring" />
                <circle cx={x(pt.r)} cy="16" r="9" style={{ fill: `var(--grade-${pt.grade ?? 'none'})` }}>
                  <title>{t('peer.dot', { name: name(pt.id), grade: pt.grade ?? '?', r: pt.r.toFixed(1) })}</title>
                </circle>
                <text x={x(pt.r)} y="20" textAnchor="middle" className="grade-letter peer-letter">{pt.grade ?? '?'}</text>
              </g>
            ))}
          </svg>
          <div className="peer-foot">
            <span className="faint small">{t('peer.legend')}</span>
            <a className="btn sm" data-testid="peer-compare" href={href(lang, 'compare', '', { ids: [projectId, ...v.nearest].join(',') })}>{t('peer.compare')} <span className="arrow">→</span></a>
          </div>
        </>
      )}
    </div>
  )
}
