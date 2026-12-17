import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import formal from './atlas-data/formal.json'
import { AnimatePresence, motion } from 'motion/react'
import { Accordion, Switch, Tabs } from '../components/kit'
import { LeadMenu } from '../components/LeadMenu'
import { NextSteps } from '../components/nextSteps'
import { PeerStrip } from '../components/peers'
import { SectionNav } from '../components/SectionNav'
import { UseData } from '../components/UseData'
import { Dimensions, Explanations, GradePanel, PurposePrimitives, SinglePointSankey } from '../components/report'
import { EvidenceChips, EvidenceLegend, Loading, QuantumChip, Section, StatStrip, useAsync } from '../components/ui'
import { Panel } from '../components/Panel'
import { componentEvidence, componentLabel, loadIndexed, loadProject, type Component, type Indexed, type ProjectDetail } from '../data'
import { GraphCanvas, type GraphHandle } from '../graph/GraphCanvas'
import { projectGraph } from '../graph/atlas'
import type { Hit } from '../graph/renderer'
import { useT } from '../i18n'
import { intakeUrl } from '../nav'
import { href, navigate, useRoute } from '../router'
import { useStore } from '../store'
import { palette } from '../theme'
import { MixBar, quantumMix } from './Projects'

/** Host name of a reference URL, or the raw string when it does not parse. */
function hostOf(u: string) {
  try { return new URL(u).hostname || u } catch { return u }
}
export default function ProjectPage({ id }: { id: string }) {
  const idx = useAsync(loadIndexed, [])
  const detail = useAsync(() => loadProject(id), [id])
  if (!idx.data || !detail.data) return <Loading error={idx.error ?? detail.error} />
  return <ProjectView idx={idx.data} d={detail.data} />
}

/** "{name}" in a translated template becomes a link. */
function withLink(template: string, link: ReactNode) {
  const [a, b = ''] = template.split('{name}')
  return <>{a}{link}{b}</>
}

function ProjectView({ idx, d }: { idx: Indexed; d: ProjectDetail }) {
  const { t, lang, category } = useT()
  const p = d.project
  const score = d.score
  const atlasId = (formal as Record<string, string>)[p.project_id]
  const scannedTargets = new Set(d.components.flatMap((c) => c.kind === 'onchain' ? c.targets : []))
  const fullScan = d.repos.every((r) => r.status === 'complete' || r.status === 'no_manifest')
    && d.onchain.length > 0 && d.onchain.every((o) => scannedTargets.has(o.target_id))
  const dimsVisible = !!score && score.status !== 'unscored'
  // Section numbers are computed from the sections shown, so they never skip (design §6).
  const sections = [
    { id: 'explain', key: 'explain', visible: true }, { id: 'next', key: 'next', visible: true },
    { id: 'dims', key: 'dims', visible: dimsVisible }, { id: 'purposes', key: 'purposes', visible: true },
    { id: 'single', key: 'single', visible: true }, { id: 'evidence', key: 'evidence', visible: true },
    { id: 'repos', key: 'repos', visible: true }, { id: 'leads', key: 'leads', visible: d.security_leads.length > 0 },
    { id: 'use-data', key: 'use', visible: true }, { id: 'lead', key: 'lead', visible: true },
  ].map((x) => ({ ...x, kicker: t(`rc.k.${x.key}`) }))
  const shown = sections.filter((x) => x.visible)
  const k = (key: string) => {
    const i = shown.findIndex((x) => x.key === key)
    return `${String(i + 1).padStart(2, '0')} · ${t(`rc.k.${key}`)}`
  }
  useSectionParam()
  return (
    <div className="page report">
      <header className="page-head rc-top">
        <div className="rc-title">
          <span className="kicker">{t('kind.project')} · <a href={href(lang, 'type', p.category)}>{category(p.category)}</a></span>
          <h1>{p.name}</h1>
          {p.description && <p className="lede">{p.description}</p>}
          {(d.tags.length > 0 || d.affiliations.length > 0) && (
            <div className="rc-tags">
              {d.tags.map((tag) => <span key={tag} className="chip" style={{ ['--c' as string]: 'var(--accent)' }}>{t(`tag.${tag}`)}</span>)}
              {d.affiliations.map((a) => (
                <span key={`${a.direction}${a.project}${a.relation}`} className="rc-aff">
                  {withLink(t(`rel.${a.relation}.${a.direction}`), <a className="cell-strong" href={href(lang, 'project', a.project)}>{idx.projectById.get(a.project)?.name ?? a.project}</a>)}
                  <a className="faint small" href={a.url}>{t('rc.source')}</a>
                </span>
              ))}
            </div>
          )}
          <div className="head-meta">
            {p.website_url && <a href={p.website_url}>{new URL(p.website_url).hostname}</a>}
            {p.docs_url && <a href={p.docs_url}>docs</a>}
            {p.github_org && <a href={`https://github.com/${p.github_org}`}>github.com/{p.github_org}</a>}
            <span className={d.code_scanned ? 'accent' : 'faint'}>{d.code_scanned ? t(fullScan ? 'p.scanned' : 'p.sourceOnly') : t('p.notScanned')}</span>
          </div>
          <div className="head-actions">
            <LeadMenu projectId={p.project_id} />
            <a className="btn primary" href={href(lang, 'atlas', '', { focus: `project:${p.project_id}` })}>{t('p.inAtlas')} <span className="arrow">→</span></a>
            {atlasId && <a className="btn" href={href(lang, 'applications', '', { node: atlasId })}>{t('page.applications')} <span className="arrow">→</span></a>}
            <a className="btn" href={`./data/cyclonedx/${encodeURIComponent(p.project_id)}.cdx.json`} download>{t('p.cdx')}</a>
          </div>
        </div>
        <div className="rc-side">
          <GradePanel score={score} />
          <PeerStrip idx={idx} projectId={p.project_id} />
        </div>
      </header>

      <SectionNav items={sections.filter((x) => x.visible).map((x) => ({ id: x.id, label: x.kicker }))} />

      <Section id="explain" kicker={k('explain')} title={t('rc.explain')}><Explanations score={score} /></Section>

      <Section id="next" testid="next-section" kicker={k('next')} title={t('rc.next')} lede={t('rc.next.d')}><NextSteps score={score} idx={idx} projectId={p.project_id} /></Section>

      {dimsVisible && (
        <Section id="dims" kicker={k('dims')} title={t('rc.dims')} lede={t('rc.dims.d')}>
          <Dimensions score={score!} grading={idx.summary.grading} idx={idx} />
        </Section>
      )}

      <Section id="purposes" kicker={k('purposes')} title={t('rc.purposes')} lede={t('rc.purposes.d')}><PurposePrimitives d={d} idx={idx} /></Section>

      <Section id="single" kicker={k('single')} title={t('rc.single')} lede={t('rc.single.d')}>
        <Panel flush><SinglePointSankey score={score} idx={idx} /></Panel>
      </Section>

      <ProjectTopology idx={idx} d={d} />

      <div id="evidence" className="section-anchor"><EvidenceSection idx={idx} d={d} kicker={k('evidence')} /></div>

      <Section id="repos" kicker={k('repos')} title={t('p.repos')}><RepoList d={d} /></Section>

      {d.security_leads.length > 0 && (
        <Section id="leads" kicker={k('leads')} title={t('rc.leads')} lede={t('rc.leads.d')}>
          <ul className="plain-list">
            {d.security_leads.map((l) => (
              <li key={l.id}>
                <span className="cell-strong">{l.summary}</span>
                <span className="faint small"> · {l.published} · {t(`kind.${l.affected_kind === 'algorithm' ? 'primitive' : l.affected_kind === 'repository' ? 'repo' : 'library'}`)}</span>
                <div className="small">{l.references.map((u) => <a key={u} href={u} style={{ marginRight: 14 }}>{hostOf(u)}</a>)}</div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section id="use-data" testid="use-data" kicker={k('use')} title={t('rc.use')} lede={t('rc.use.d')}><UseData d={d} idx={idx} /></Section>

      <Section id="lead" kicker={k('lead')} title={t('rc.lead')} lede={t('rc.lead.d')}>
        <div className="head-actions">
          <a className="btn" href={intakeUrl('dependency', p.project_id)} target="_blank" rel="noopener noreferrer">{t('ct.dependency')} <span className="arrow">↗</span></a>
          <a className="btn" href={intakeUrl('security', p.project_id)} target="_blank" rel="noopener noreferrer">{t('ct.security')} <span className="arrow">↗</span></a>
          <a className="btn" href={intakeUrl('project', p.project_id)} target="_blank" rel="noopener noreferrer">{t('ct.project')} <span className="arrow">↗</span></a>
          <a className="btn" href={href(lang, 'contribute')}>{t('page.contribute')} <span className="arrow">→</span></a>
        </div>
      </Section>
    </div>
  )
}

/** Scrolls to ?section=<id> once the element exists (up to 20 frames), then removes the parameter. */
export function useSectionParam() {
  const { query, lang, page, id } = useRoute()
  const section = query.get('section')
  useEffect(() => {
    if (!section) return
    let n = 0, raf = 0
    const tryScroll = () => {
      const el = document.getElementById(section)
      if (el) {
        el.scrollIntoView({ block: 'start' })
        const rest = new URLSearchParams(query)
        rest.delete('section')
        navigate(href(lang, page, id, rest.toString() ? Object.fromEntries(rest) : undefined), true)
        return
      }
      if (++n < 20) raf = requestAnimationFrame(tryScroll)
    }
    raf = requestAnimationFrame(tryScroll)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section])
}

/** Repositories with purpose and status; archived and unreachable ones are labelled (§5.3 item 7). */
function RepoList({ d }: { d: ProjectDetail }) {
  const { t, num } = useT()
  const mode = useStore((s) => s.mode)
  return (
    <table className="table repo-table">
      <thead><tr>
        <th>{t('kind.repo')}</th><th>{t('rc.purpose')}</th><th>{t('p.lang')}</th><th>{t('p.status')}</th>
        {mode === 'expert' && <th>{t('p.commit')}</th>}
      </tr></thead>
      <tbody>{d.repos.map((r) => {
        const state = r.archived ? 'archived' : !r.reachable ? 'gone' : null
        return (
          <tr key={r.id} className={state ? 'repo-dead' : undefined}>
            <td>
              <a className="cell-strong" href={r.url}>{r.url.replace('https://github.com/', '')}</a>
              {r.stars ? <span className="faint small"> · ★ {num(r.stars)}</span> : null}
              {mode === 'expert' && <div className="faint small mono">{r.role}</div>}
              {r.notes && <div className="faint small">{r.notes}</div>}
            </td>
            <td>{t(`purpose.${r.purpose}`)}</td>
            <td className="muted">{r.lang ?? '—'}</td>
            <td>{state ? <span className="chip" style={{ ['--c' as string]: 'var(--q-grover)' }}>{t(`repo.${state}`)}</span>
              : <span className="muted small">{t(`scan.${r.status ?? 'none'}`)}</span>}</td>
            {mode === 'expert' && <td className="mono small">{r.commit ? <a href={`${r.url}/tree/${r.commit}`}>{r.commit.slice(0, 12)}</a> : '—'}</td>}
          </tr>
        )
      })}</tbody>
    </table>
  )
}

/** Evidence details: collapsed by default in plain mode, open in expert mode (§5.4). */
function EvidenceSection({ idx, d, kicker }: { idx: Indexed; d: ProjectDetail; kicker: string }) {
  const { t } = useT()
  const mode = useStore((s) => s.mode)
  return (
    <section className="section">
      <Accordion key={mode} defaultValue={mode === 'expert' ? ['evidence'] : []} items={[{
        value: 'evidence',
        head: <span className="acc-head"><span className="kicker">{kicker}</span><span className="acc-title">{t('rc.evidence')}</span><span className="faint small">{t('rc.evidence.d')}</span></span>,
        body: () => <EvidenceTabs idx={idx} d={d} />,
      }]} />
    </section>
  )
}

function EvidenceTabs({ idx, d }: { idx: Indexed; d: ProjectDetail }) {
  const { t, lang, family, num } = useT()
  const mode = useStore((s) => s.mode)
  const summary = idx.projectById.get(d.project.project_id)!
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
    <>
      <StatStrip items={[[d.repos.length, t('p.repos')], [d.onchain.length, t('p.onchain')], [Object.keys(d.primitives).length, t('p.primitives')],
        [d.components.length, t('kind.component')], [d.claims.filter((c) => c.source_type === 'official_docs' || c.source_type === 'whitepaper').length, t('p.claims')], [d.claims.length, t('p.tabs.claims')]]} />
      <div className="mix-row"><span className="tag">{t('p.quantumMix')}</span><MixBar mix={quantumMix(idx, summary)} /></div>
      {d.reach[0] + d.reach[1] + (d.reach_unknown ?? 0) > 0 && <p className="faint small">{t('p.reach', { a: d.reach[0], b: d.reach[1] })}{!!d.reach_unknown && t('p.unknown', { n: d.reach_unknown })}</p>}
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
                <summary>{t('p.entryFindings', { n: num(d.entry_findings.length) })}</summary>
                <ul className="plain-list">
                  {d.entry_findings.map((f, i) => <li key={i}>
                    <a className="mono small" href={f.url}>{f.path}:{f.line}</a>
                    <div>{idx.algoById.get(f.algo_id)?.name ?? f.algo_id} · {f.scope} · {t(f.reachable === null ? 'p.unresolved' : f.reachable ? 'p.reached' : 'p.unreached')}</div>
                    {mode === 'expert' && f.entry_unit && <div className="mono faint small">{f.entry_unit}</div>}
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
    </>
  )
}

function EvidenceList({ comps, claims, idx, d }: { comps: Component[]; claims: ProjectDetail['claims']; idx: Indexed; d: ProjectDetail }) {
  const { t, num } = useT()
  const mode = useStore((s) => s.mode)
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
        // Plain mode names code and on-chain components by their primitives instead of the rule id.
        const shown = mode === 'expert' || c.kind === 'library' ? name : c.algos.map((a) => idx.algoById.get(a)?.name ?? a).join(', ')
        return (
          <div className="evidence-item" key={`${c.kind}${c.id}`} style={{ ['--c' as string]: `var(--ev-${ev})` }}>
            <span className="tag">{t(`kind.${kind}`)} · {t(`ev.${ev}`)}</span>
            <span className="mono">{shown}</span>
            {c.kind === 'library' && <span className="faint small">{c.versions.join(', ')} · {c.repos.map((r) => d.repos.find((x) => x.id === r)?.url.replace('https://github.com/', '') ?? r).join(', ')}</span>}
            {c.kind === 'code' && c.examples.map((e) => (
              <span key={e.url} className="ex">
                <a className="mono small" href={e.url}>{e.path}{e.line ? `:${e.line}` : ''}</a>
                {e.scope && e.scope !== 'production' && <span className="tag">{e.scope}</span>}
                {e.snippet && <span className="snippet">{e.snippet}</span>}
              </span>
            ))}
            {c.kind === 'code' && c.files > c.examples.length && <span className="faint small">{t('p.files', { n: num(c.files) })}</span>}
            {c.kind === 'onchain' && mode === 'expert' && c.details.map((x, i) => <span key={i} className="snippet">{x.target} · {x.address.slice(0, 12)}… · #{x.block} · {x.detail}</span>)}
            {c.kind === 'onchain' && mode === 'plain' && <span className="faint small">{c.targets.map((x) => x.split('/')[1] ?? x).join(', ')}</span>}
          </div>
        )
      })}
    </div>
  )
}

/** Topology: collapsed by default in plain mode, open in expert mode, like the evidence section (design §13). */
function ProjectTopology({ idx, d }: { idx: Indexed; d: ProjectDetail }) {
  const { t } = useT()
  const mode = useStore((s) => s.mode)
  return (
    <section className="section topo">
      <Accordion key={mode} defaultValue={mode === 'expert' ? ['topology'] : []} items={[{
        value: 'topology',
        head: <span className="acc-head"><span className="kicker">{t('p.topology')}</span><span className="acc-title">{d.project.name}</span><span className="faint small">{t('rc.topology.d')}</span></span>,
        body: () => <TopologyView idx={idx} d={d} />,
      }]} />
    </section>
  )
}

function TopologyView({ idx, d }: { idx: Indexed; d: ProjectDetail }) {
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
    <>
      <div className="topo-tools"><Switch checked={nonprod} onChange={setNonprod} label={t('filter.nonprod')} /></div>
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
    </>
  )
}
