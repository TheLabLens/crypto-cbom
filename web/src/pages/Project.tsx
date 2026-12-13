import formal from './atlas-data/formal.json'
import { useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Accordion, Switch, Tabs } from '../components/kit'
import { EvidenceChips, EvidenceLegend, Loading, PageHead, QuantumChip, StatStrip, useAsync } from '../components/ui'
import { componentEvidence, componentLabel, loadIndexed, loadProject, type Component, type Indexed, type ProjectDetail } from '../data'
import { GraphCanvas, type GraphHandle } from '../graph/GraphCanvas'
import { projectGraph } from '../graph/atlas'
import type { Hit } from '../graph/renderer'
import { useT } from '../i18n'
import { href } from '../router'
import { useStore } from '../store'
import { palette } from '../theme'
import { MixBar, quantumMix } from './Projects'

export default function ProjectPage({ id }: { id: string }) {
  const idx = useAsync(loadIndexed, [])
  const detail = useAsync(() => loadProject(id), [id])
  if (!idx.data || !detail.data) return <Loading error={idx.error ?? detail.error} />
  return <ProjectView idx={idx.data} d={detail.data} />
}

function ProjectView({ idx, d }: { idx: Indexed; d: ProjectDetail }) {
  const { t, lang, category, family, num } = useT()
  const p = d.project
  const atlasId = (formal as Record<string,string>)[p.project_id]
  const scannedTargets = new Set(d.components.flatMap((c) => c.kind === 'onchain' ? c.targets : []))
  const fullScan = d.repos.every((r) => r.status === 'complete' || r.status === 'no_manifest')
    && d.onchain.length > 0 && d.onchain.every((o) => scannedTargets.has(o.target_id))
  const summary = idx.projectById.get(p.project_id)!
  const byFamily = useMemo(() => {
    const groups = new Map<string, [string, number][]>()
    for (const [a, m] of Object.entries(d.primitives)) {
      const al = idx.algoById.get(a)
      if (!al) continue
      ;(groups.get(al.family) ?? groups.set(al.family, []).get(al.family)!).push([a, m])
    }
    for (const list of groups.values()) list.sort((x, y) => y[1] - x[1])
    return [...groups].sort((a, b) => b[1].length - a[1].length)
  }, [d, idx])
  const compsFor = (algo: string) => d.components.filter((c) => c.algos.includes(algo))
  const claimsFor = (algo: string) => d.claims.filter((c) => c.algo_id === algo)

  return (
    <div className="page">
      <PageHead kicker={`${t('kind.project')} · ${category(p.category)}`} title={p.name} lede={p.description ?? undefined}>
        <div className="head-meta">
          {p.website_url && <a href={p.website_url}>{new URL(p.website_url).hostname}</a>}
          {p.docs_url && <a href={p.docs_url}>docs</a>}
          {p.github_org && <a href={`https://github.com/${p.github_org}`}>github.com/{p.github_org}</a>}
          <span className={d.code_scanned ? 'accent' : 'faint'}>{d.code_scanned ? t(fullScan ? 'p.scanned' : 'p.sourceOnly') : t('p.notScanned')}</span>
          {d.reach[0] + d.reach[1] + (d.reach_unknown ?? 0) > 0 && <span className="faint mono small">{t('p.reach', { a: d.reach[0], b: d.reach[1] })}{!!d.reach_unknown && t('p.unknown', { n: d.reach_unknown })}</span>}
        </div>
        <div className="head-actions">
          <a className="btn primary" href={href(lang, 'atlas', '', { focus: `project:${p.project_id}` })}>{t('p.inAtlas')} <span className="arrow">→</span></a>
          <a className="btn" href={`./data/cyclonedx/${encodeURIComponent(p.project_id)}.cdx.json`} download>{t('p.cdx')}</a>
        </div>
        {atlasId && <a className="btn" href={href(lang, 'applications', '', {node:atlasId})}>{t('page.applications')} →</a>}
      </PageHead>
      <StatStrip items={[[d.repos.length, t('p.repos')], [d.onchain.length, t('p.onchain')], [Object.keys(d.primitives).length, t('p.primitives')],
        [d.components.length, t('kind.component')], [d.claims.filter((c) => c.source_type === 'official_docs' || c.source_type === 'whitepaper').length, t('p.claims')], [d.claims.length, t('p.tabs.claims')]]} />
      <div className="mix-row"><span className="tag">{t('p.quantumMix')}</span><MixBar mix={quantumMix(idx, summary)} /></div>

      <ProjectTopology idx={idx} d={d} />

      <div className="section">
        <Tabs tabs={[
          {
            value: 'prims', label: t('p.tabs.primitives'), content: (
              <div>
                {byFamily.map(([fam, list]) => (
                  <div className="family-block" key={fam}>
                    <h3><span>{family(fam)}</span><span className="faint num small">{list.length}</span></h3>
                    <Accordion items={list.map(([a, m]) => {
                      const al = idx.algoById.get(a)!
                      return {
                        value: a,
                        head: <span className="acc-head"><a href={href(lang, 'primitive', a)} onClick={(e) => e.stopPropagation()} className="cell-strong">{al.name}</a><QuantumChip q={al.quantum} /><EvidenceChips mask={m} /></span>,
                        body: () => <EvidenceList comps={compsFor(a)} claims={claimsFor(a)} idx={idx} d={d} />,
                      }
                    })} />
                  </div>
                ))}
              </div>
            ),
          },
          {
            value: 'sources', label: t('p.tabs.sources'), content: (
              <div className="two-col">
                <div>
                  <h3 className="sub-h">{t('p.repos')}</h3>
                  <ul className="plain-list">
                    {d.repos.map((r) => (
                      <li key={r.id}>
                        <a href={r.url} className="cell-strong">{r.url.replace('https://github.com/', '')}</a>
                        <span className="faint small"> · {r.role} · {r.lang ?? '—'}{r.stars ? ` · ★ ${num(r.stars)}` : ''}</span>
                        {r.commit && <div className="mono faint small">{t('p.commit')} <a href={`${r.url}/tree/${r.commit}`}>{r.commit.slice(0, 12)}</a> · {r.status}</div>}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="sub-h">{t('p.onchain')}</h3>
                  {d.onchain.length ? (
                    <ul className="plain-list">
                      {d.onchain.map((o) => (
                        <li key={o.target_id}>
                          <span className="cell-strong">{o.target_id.split('/')[1]}</span><span className="faint small"> · {o.chain} · {o.role}</span>
                          <div className="mono small" style={{ wordBreak: 'break-all' }}>{o.address}</div>
                          <a className="small" href={o.source_url}>{new URL(o.source_url).hostname}</a>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="faint">—</p>}
                </div>
                {!!d.entry_findings?.length && <details>
                  <summary>{t('p.entryFindings', { n: d.entry_findings.length })}</summary>
                  <ul className="plain-list">
                    {d.entry_findings.map((f, i) => <li key={i}>
                      <a className="mono small" href={f.url}>{f.path}:{f.line}</a>
                      <div>{f.algo_id} · {f.scope} · {t(f.reachable === null ? 'p.unresolved' : f.reachable ? 'p.reached' : 'p.unreached')}</div>
                      {f.entry_unit && <div className="mono faint small">{f.entry_unit}</div>}
                    </li>)}
                  </ul>
                </details>}
              </div>
            ),
          },
          {
            value: 'claims', label: t('p.tabs.claims'), content: d.claims.length ? (
              <ul className="plain-list">
                {d.claims.map((c, i) => (
                  <li key={i}>
                    <a className="cell-strong" href={href(lang, 'primitive', c.algo_id)}>{idx.algoById.get(c.algo_id)?.name}</a>
                    <span className="faint small"> · {c.usage_context} · {c.source_type}</span>
                    {c.verbatim_quote && <blockquote className="quote">“{c.verbatim_quote}”</blockquote>}
                    {c.notes && <p className="small muted">{c.notes}</p>}
                    <a className="small" href={c.evidence_url}>{c.evidence_url}</a>
                  </li>
                ))}
              </ul>
            ) : <p className="faint">{t('p.noClaims')}</p>,
          },
        ]} />
      </div>
    </div>
  )
}

function EvidenceList({ comps, claims, idx, d }: { comps: Component[]; claims: ProjectDetail['claims']; idx: Indexed; d: ProjectDetail }) {
  const { t, num } = useT()
  void idx
  return (
    <div className="evidence-list">
      {claims.map((c, i) => (
        <div className="evidence-item" key={`c${i}`} style={{ ['--c' as string]: 'var(--ev-claim)' }}>
          <span className="tag">{t('ev.claim')}</span>
          <a href={c.evidence_url}>{c.evidence_url}</a>
          {c.verbatim_quote && <span className="snippet">“{c.verbatim_quote}”</span>}
        </div>
      ))}
      {comps.map((c) => {
        const ev = componentEvidence(c)
        const { kind, name } = componentLabel(c)
        return (
          <div className="evidence-item" key={`${c.kind}${c.id}`} style={{ ['--c' as string]: `var(--ev-${ev})` }}>
            <span className="tag">{t(`kind.${kind}`)} · {t(`ev.${ev}`)}</span>
            <span className="mono">{name}</span>
            {c.kind === 'library' && <span className="faint small">{c.versions.join(', ')} · {c.repos.map((r) => d.repos.find((x) => x.id === r)?.url.replace('https://github.com/', '') ?? r).join(', ')}</span>}
            {c.kind === 'code' && c.examples.map((e) => (
              <span key={e.url} className="ex">
                <a className="mono small" href={e.url}>{e.path}{e.line ? `:${e.line}` : ''}</a>
                {e.scope && e.scope !== 'production' && <span className="tag">{e.scope}</span>}
                {e.snippet && <span className="snippet">{e.snippet}</span>}
              </span>
            ))}
            {c.kind === 'code' && c.files > c.examples.length && <span className="faint small">{t('p.files', { n: num(c.files) })}</span>}
            {c.kind === 'onchain' && c.details.map((x, i) => <span key={i} className="snippet">{x.target} · {x.address.slice(0, 12)}… · #{x.block} · {x.detail}</span>)}
          </div>
        )
      })}
    </div>
  )
}

function ProjectTopology({ idx, d }: { idx: Indexed; d: ProjectDetail }) {
  const { t, lang } = useT()
  const theme = useStore((s) => s.theme)
  const [nonprod, setNonprod] = useState(false)
  const [hover, setHover] = useState<Hit | null>(null)
  const ref = useRef<GraphHandle>(null)
  const labels = [t('layer.project'), t('layer.source'), t('layer.component'), t('layer.primitive'), t('layer.family')]
  const g = useMemo(() => projectGraph(idx, d, palette(theme), labels, nonprod),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [idx, d, theme, nonprod, lang])
  const onClick = (i: number | null) => {
    if (i === null) { ref.current?.renderer?.highlight(null); return }
    const nodes = new Set([i]), links: number[] = []
    // Highlight everything reachable from the clicked node along the radial chain.
    const walk = (n: number, dir: 1 | -1) => g.links.forEach((l, li) => {
      const [a, b] = dir === 1 ? [l.s, l.t] : [l.t, l.s]
      if (a === n && !nodes.has(b)) { nodes.add(b); links.push(li); walk(b, dir) } else if (a === n) links.push(li)
    })
    walk(i, 1); walk(i, -1)
    ref.current?.renderer?.highlight(nodes, links)
  }
  const hit = hover ? g.refs[hover.index] : null
  return (
    <section className="section topo">
      <div className="section-head">
        <div><span className="kicker">{t('p.topology')}</span><h2>{d.project.name}</h2></div>
        <Switch checked={nonprod} onChange={setNonprod} label={t('filter.nonprod')} />
      </div>
      <div className="topo-canvas">
        <GraphCanvas ref={ref} graph={g} onHover={setHover} onClick={onClick} ticks={220} />
        <AnimatePresence>
          {hover && hit && (
            <motion.div className="atlas-tip glass" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.1 }}
              style={{ left: hover.sx + 12, top: hover.sy + 12 }}>
              <span className="tag">{t(`kind.${hit.type}`)}</span>
              <strong>{g.nodes[hover.index].label}</strong>
              {hit.type === 'component' && <span className="faint small">{(hit.data as Component).algos.map((a) => idx.algoById.get(a)?.name ?? a).join(', ')}</span>}
            </motion.div>
          )}
        </AnimatePresence>
        <div className="topo-legend"><EvidenceLegend compact kinds={['source', 'onchain', 'dep', 'path', 'claim']} /></div>
      </div>
    </section>
  )
}
