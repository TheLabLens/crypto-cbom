import { ProjectName } from '../components/ProjectLogo'
import { useMemo } from 'react'
import { DataTable, type Column } from '../components/DataTable'
import { Panel } from '../components/Panel'
import { Loading, Notice, PageHead, useAsync } from '../components/ui'
import { libName, loadIndexed, loadLibs } from '../data'
import { useT } from '../i18n'
import { href, navigate } from '../router'

interface Hit { kind: 'project' | 'library' | 'primitive'; id: string; name: string; reason: string }

/** Lens selector table and the selected lens's hits (design §5.18); used by `lenses` (first lens) and `lens/<id>`.
 *  On `lenses` the hits table is capped lower so the overview stays near its pre-v5 length (AC-3). */
export function LensWorkspace({ id }: { id?: string }) {
  const idx = useAsync(loadIndexed, [])
  // Library names only; the hits render with names derived from the purl until (or unless) libs.json arrives.
  const libs = useAsync(loadLibs, [])
  const { t, lang, num } = useT()
  const lenses = idx.data?.summary.lenses ?? []
  const found = id ? lenses.find((l) => l.id === id) : undefined
  const lens = found ?? lenses[0]
  const hits = useMemo<Hit[]>(() => {
    if (!lens || !idx.data) return []
    const names = new Map((libs.data ?? []).map((l) => [l.id, l.name]))
    const out: Hit[] = []
    for (const [pid, reason] of lens.nodes.project ?? []) out.push({ kind: 'project', id: pid, name: idx.data.projectById.get(pid)?.name ?? pid, reason })
    for (const [lid, reason] of lens.nodes.crypto_lib ?? []) out.push({ kind: 'library', id: lid, name: names.get(lid) ?? libName(lid), reason })
    for (const [aid, reason] of lens.nodes.algorithm ?? []) out.push({ kind: 'primitive', id: aid, name: idx.data.algoById.get(aid)?.name ?? aid, reason })
    return out
  }, [lens, idx.data, libs.data])
  if (!idx.data) return <Loading error={idx.error} />
  const cols: Column<Hit>[] = [
    { key: 'kind', header: t('tbl.type'), width: '110px', render: (h) => <span className="tag">{t(`kind.${h.kind}`)}</span>, sort: (h) => h.kind },
    { key: 'name', header: t('tbl.name'), width: 'minmax(180px, 1.5fr)', render: (h) => h.kind === 'project' ? <ProjectName id={h.id} name={h.name} className="cell-strong" /> : <span className="cell-strong">{h.name}</span>, sort: (h) => h.name },
    { key: 'reason', header: t('tbl.reason'), width: 'minmax(240px, 3fr)', render: (h) => <span className="muted small ellipsis" title={h.reason}>{h.reason}</span>, sort: (h) => h.reason },
  ]
  const n = (l: (typeof lenses)[number], k: 'project' | 'crypto_lib' | 'algorithm') => l.nodes[k]?.length ?? 0
  return (
    <div className="page">
      {/* lens/<id> names its lens in the h1; the overview and an unknown id keep the page title. */}
      <PageHead kicker={found ? t('page.lenses') : t('nav.risk')} title={found ? found.title[lang] : t('page.lenses')} lede={t('page.lenses.d')} />
      {id && !found && <Notice>{t('lens.unknown', { id })}</Notice>}
      <Panel flush className="lens-select">
        <div className="table-scroll">
          <table className="table lens-table">
            <thead><tr>
              <th className="lens-ix">#</th><th>{t('lens.col.lens')}</th><th>{t('lens.col.desc')}</th>
              <th className="r">{t('stat.projects')}</th><th className="r">{t('stat.libraries')}</th><th className="r">{t('stat.primitives')}</th>
            </tr></thead>
            <tbody>
              {lenses.map((l, i) => (
                <tr key={l.id} className={l.id === lens?.id ? 'selected' : undefined}>
                  <td className="lens-ix mono accent">{String(i + 1).padStart(2, '0')}</td>
                  <td className="lens-name">
                    <a className="cell-strong" href={href(lang, 'lens', l.id)} aria-current={l.id === lens?.id ? 'true' : undefined}>{l.title[lang]}</a>
                    {l.id === 'ai_math_watch' && <a className="small lens-extra" href={href(lang, 'ai-math')}>{t('page.ai-math')} →</a>}
                  </td>
                  <td className="muted small lens-desc" title={l.description[lang]}>{l.description[lang]}</td>
                  <td className="r"><span className="num">{num(n(l, 'project'))}</span></td>
                  <td className="r"><span className="num">{num(n(l, 'crypto_lib'))}</span></td>
                  <td className="r"><span className="num">{num(n(l, 'algorithm'))}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      {lens && (
        <Panel flush className="lens-hits" title={lens.title[lang]} count={num(hits.length)}
          actions={<a className="btn sm" href={href(lang, 'atlas', '', { lens: lens.id })}>{t('lens.open')} <span className="arrow">→</span></a>}>
          <DataTable rows={hits} columns={cols} rowKey={(h) => `${h.kind}:${h.id}`} onRow={(h) => navigate(href(lang, h.kind, h.id))} maxHeight={id ? 620 : 360} />
        </Panel>
      )}
    </div>
  )
}

export default function LensPage({ id }: { id: string }) {
  return <LensWorkspace id={id} />
}
