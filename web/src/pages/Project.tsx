import { ProjectLogo, ProjectName } from '../components/ProjectLogo'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import formal from './atlas-data/formal.json'
import { AnimatePresence, motion } from 'motion/react'
import { Accordion, Switch } from '../components/kit'
import { LeadMenu } from '../components/LeadMenu'
import { NextSteps } from '../components/nextSteps'
import { PeerStrip } from '../components/peers'
import { SectionNav } from '../components/SectionNav'
import { UseData } from '../components/UseData'
import { Dimensions, Explanations, GradeBadge, PurposePrimitives, SinglePointSankey } from '../components/report'
import { EvidenceLegend, Loading, useAsync } from '../components/ui'
import { Panel } from '../components/Panel'
import { RelatedArticles } from '../components/RelatedArticles'
import { loadIndexed, loadProject, type Component, type Indexed, type ProjectDetail } from '../data'
import { GraphCanvas, type GraphHandle } from '../graph/GraphCanvas'
import { projectGraph } from '../graph/atlas'
import type { Hit } from '../graph/renderer'
import { useT } from '../i18n'
import { activePage, intakeUrl } from '../nav'
import { href, navigate, useRoute } from '../router'
import { useStore } from '../store'
import { palette } from '../theme'
import { Icon } from '../components/Icons'
import { EvidenceTicks } from '../components/Metrics'
import { Markup } from '../components/Term'
import { ProjectEvidence } from '../components/ProjectEvidence'
import { peerView } from '../lib/peers'
import './Project.css'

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

const legacySections: Record<string, string> = { single: 'topology', repos: 'evidence', leads: 'evidence' }

/** Scrolls to ?section=<id> once the element exists (up to 20 frames), then removes the parameter. */
export function useSectionParam() {
  const { query, lang, page, id } = useRoute()
  const target = query.get('section')
  const section = page === 'project' && target && Object.hasOwn(legacySections, target) ? legacySections[target] : target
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
  }, [section, target])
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
              <strong>{hit.type === 'project'
                ? <ProjectName id={hit.id} name={g.nodes[hover.index].label} />
                : g.nodes[hover.index].label}</strong>
              {hit.type === 'component' && <span className="faint small">{(hit.data as Component).algos.map((a) => idx.algoById.get(a)?.name ?? a).join(', ')}</span>}
            </motion.div>
          )}
        </AnimatePresence>
        <div className="topo-legend"><EvidenceLegend compact kinds={['source', 'onchain', 'dep', 'path', 'claim']} /></div>
      </div>
    </>
  )
}

type ReportProps = { idx: Indexed; d: ProjectDetail }

function ProjectView({ idx, d }: ReportProps) {
  const { t, lang, category } = useT()
  const { project: p, score } = d
  const track = activePage('project', p.category) ?? 'board'
  const back = href(lang, track, '', track === 'chains' ? { tab: p.category } : undefined)
  const hasPrimitives = Object.keys(d.primitives).length > 0
  const hasSources = d.repos.length + d.onchain.length + (d.entry_findings?.length ?? 0) > 0
  const hasSingles = score?.factors.some((f) => f.dim === 'S' && f.lib && f.delta > 0)
  const hasPurposes = d.claims.length > 0 || d.components.some((c) => c.algos.length && (c.kind !== 'library' || c.production))
  const sections = [
    { id: 'explain', content: score && <>
      <Explanations score={score} hideEmpty />
      <div id="next" data-testid="next-section"><NextSteps score={score} idx={idx} projectId={p.project_id} /></div>
    </> },
    { id: 'dims', content: score && score.status !== 'unscored' && <>
      <Dimensions score={score} grading={idx.summary.grading} idx={idx} />
      <PeerStrip idx={idx} projectId={p.project_id} />
    </> },
    { id: 'purposes', content: hasPurposes && <PurposePrimitives d={d} idx={idx} pills /> },
    { id: 'topology', content: (hasSingles || d.components.length > 0 || hasPrimitives) && <>
      {hasSingles && <p className="report-note">{t('rc.single.d')}</p>}
      <Panel flush><SinglePointSankey score={score} idx={idx} responsive /></Panel>
      <div className="topo">
        <Accordion items={[{
          value: 'topology',
          head: <span className="acc-head"><strong>{t('report.graph')}</strong><span className="muted small">{t('rc.topology.d')}</span></span>,
          body: () => <TopologyView idx={idx} d={d} />,
        }]} />
      </div>
    </> },
    { id: 'evidence', content: (hasPrimitives || hasSources || d.claims.length > 0 || d.security_leads.length > 0)
      && <ProjectEvidence idx={idx} d={d} /> },
    { id: 'use-data', content: <>
      <UseData d={d} idx={idx} />
      <div id="lead">
        <h3>{t('lead.menu')}</h3>
        <p className="report-note">{t('rc.lead.d')}</p>
        <div className="head-actions">
          {(['dependency', 'security', 'project'] as const).map((k) => (
            <a key={k} className="btn sm" href={intakeUrl(k, p.project_id)} target="_blank" rel="noopener noreferrer">{t(`ct.${k}`)} <Icon name="external" size={15} /></a>
          ))}
          <a className="btn sm" href={href(lang, 'contribute')}>{t('page.contribute')} →</a>
        </div>
      </div>
    </> },
  ].map((s, i) => ({
    ...s, number: String(i + 1).padStart(2, '0'), title: t(`report.${s.id}`),
    label: t(s.id === 'purposes' ? 'report.inventory' : `report.${s.id}`),
  })).filter((s) => s.content)
  useSectionParam()
  return (
    <div className="page report">
      <a className="report-back" href={back}>← {t('report.back', { track: track === 'board' ? t('nav.board') : category(p.category) })}</a>
      <ProjectHero idx={idx} d={d} />
      <RelatedArticles refs={['project:' + p.project_id]} />
      <div className="report-layout">
        <SectionNav items={sections} />
        <article aria-label={p.name}>
          {sections.map(({ id, number, title, content }) => (
            <section className="section" key={id} id={id} aria-labelledby={`title-${id}`} data-testid={id}>
              <h2 id={`title-${id}`}><span className="mono">{number}</span>{title}</h2>
              {content}
            </section>
          ))}
        </article>
      </div>
    </div>
  )
}

function ProjectHero({ idx, d }: ReportProps) {
  const { t, lang, category, num } = useT()
  const { project: p, score } = d
  const id = p.project_id
  const atlasId = (formal as Record<string, string>)[id]
  const peers = peerView(idx, id).nearest
  const limited = score?.scope === 'sdk_only' || p.category === 'CEX' || p.category === 'Custody'
  const verdict = score?.explanations[lang]?.grade?.[0] || p.description || t(`status.${score?.status ?? 'unscored'}`)
  const mask = Object.values(d.primitives).reduce((m, n) => m | n, 0)
  const scored = score && score.status !== 'unscored'
  const status = score?.status ?? 'unscored'
  return (
    <header className="rc-top">
      {limited && <div className="report-scope"><Icon name="single-points" />{t('report.scope')}</div>}
      <div className="rc-title">
        <div className="rc-tags">
          <h1 className="project-heading"><ProjectLogo id={id} name={p.name} size={40} variant="hero" />{p.name}</h1>
          <a className="chip" href={href(lang, 'type', p.category)}>{category(p.category)}</a>
          {d.tags.map((tag) => <span key={tag} className="chip">{t(`tag.${tag}`)}</span>)}
        </div>
        {d.affiliations.length > 0 && <div className="rc-tags">
          {d.affiliations.map((a) => (
            <span key={`${a.direction}${a.project}${a.relation}`} className="rc-aff">
              {withLink(t(`rel.${a.relation}.${a.direction}`), <a className="ent" href={href(lang, 'project', a.project)}><ProjectName size={16} id={a.project} name={idx.projectById.get(a.project)?.name ?? a.project} /></a>)}
              <a className="small" href={a.url}>{t('rc.source')} ↗</a>
            </span>
          ))}
        </div>}
        <p className="report-verdict"><Markup text={verdict} /></p>
        <div className="head-actions">
          {p.website_url && <a className="btn" href={p.website_url}><Icon name="external" />{t('report.website')}</a>}
          {p.github_org && <a className="btn" href={`https://github.com/${p.github_org}`}><Icon name="primitives" />GitHub</a>}
          {p.docs_url && <a className="btn" href={p.docs_url}><Icon name="method" />{t('report.docs')}</a>}
          <a className="btn" href={href(lang, 'compare', '', { ids: [id, ...peers].join(',') })}><Icon name="compare" />{t('report.compare')}</a>
          <a className="btn" href={href(lang, 'atlas', '', { focus: `project:${id}` })}><Icon name="atlas" />{t('p.inAtlas')}</a>
          {atlasId && <a className="btn report-app" href={href(lang, 'applications', '', { node: atlasId })}><Icon name="applications" />{t('report.apps')}</a>}
          <LeadMenu projectId={id} />
        </div>
      </div>
      <div className="rc-side" data-testid="grade-panel">
        <div className="report-rating">
          <GradeBadge grade={score?.grade ?? null} scope={score?.scope} size="lg" />
          <div>
            <strong>{t('dim.r')} <span className="num">R {scored ? score.r.toFixed(1) : '—'}</span></strong>
            <div className="muted small">{t(status === 'scored' ? 'status.scored' : `status.${status}.short`)}
              {score && <> · {t('rc.confidence')} {t(`conf.${score.confidence}`)}</>}
            </div>
          </div>
        </div>
        {scored && <div className="report-bars">
          {(['q', 's', 'f', 'c'] as const).map((key) => (
            <div key={key} className={`dim-${key}`} title={t(`dim.${key}.d`)}>
              <b className="mono">{key.toUpperCase()}</b> {t(`dim.${key}`)}
              <span className="num">{score[key].toFixed(1)}</span>
              <span className="report-track"><i style={{ width: `${score[key]}%` }} /></span>
            </div>
          ))}
        </div>}
        <div className="report-metrics">
          <span>{t('report.strongest')} <EvidenceTicks mask={mask} scope={score?.scope} /></span>
          <span>{t('report.surface')} <b className="num">{scored ? num(score.q_surface) : '—'}</b></span>
        </div>
      </div>
    </header>
  )
}
