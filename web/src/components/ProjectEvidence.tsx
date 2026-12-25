import { useEffect, useMemo, useState } from 'react'
import * as Tabs from '@radix-ui/react-tabs'
import { componentEvidence, componentLabel, EV, type Component, type Indexed, type ProjectDetail } from '../data'
import { useT } from '../i18n'
import { href, useRoute } from '../router'
import { useStore } from '../store'
import { Accordion } from './kit'
import { EvidenceChips, QuantumChip } from './ui'

type Props = { d: ProjectDetail; idx: Indexed }

/** Host name of a reference URL, or the raw string when it does not parse. */
function hostOf(u: string) {
  try { return new URL(u).hostname || u } catch { return u }
}

export function ProjectEvidence({ d, idx }: Props) {
  const { t, num } = useT()
  const section = useRoute().query.get('section')
  const primitives = Object.keys(d.primitives).length
  // Each deployment counts once. Its individual detections are nested under that target.
  const sources = d.repos.length + d.onchain.length + (d.entry_findings?.length ?? 0)
  const leads = d.security_leads.length
  const first = primitives ? 'primitives' : sources ? 'sources' : d.claims.length ? 'claims' : 'leads'
  const [tab, setTab] = useState(first)
  useEffect(() => {
    if (section === 'evidence') setTab(first)
    if (section === 'repos') setTab('sources')
    if (section === 'leads' && leads) setTab('leads')
  }, [section, first, leads])
  const items = [
    { id: 'primitives', label: t('report.primitives'), count: primitives, content: <PrimitiveEvidence d={d} idx={idx} /> },
    { id: 'sources', label: t('report.sources'), count: sources, content: <Sources d={d} idx={idx} /> },
    { id: 'claims', label: t('p.tabs.claims'), count: d.claims.length, content: <Claims d={d} idx={idx} /> },
  ]
  if (leads) items.push({ id: 'leads', label: t('rc.k.leads'), count: leads, content: (
    <>
      <p className="report-note">{t('rc.leads.d')}</p>
      <ul className="plain-list">
        {d.security_leads.map((l) => (
          <li key={l.id}>
            <span className="cell-strong">{l.summary}</span>
            <span className="faint small"> · {l.published} · {t(`kind.${l.affected_kind === 'algorithm' ? 'primitive' : l.affected_kind === 'repository' ? 'repo' : 'library'}`)}</span>
            <div className="small">{l.references.map((u) => <a key={u} href={u} style={{ marginRight: 14 }}>{hostOf(u)}</a>)}</div>
          </li>
        ))}
      </ul>
    </>
  ) })
  return (
    <Tabs.Root className="k-tabs" value={tab} onValueChange={setTab}>
      <Tabs.List className="k-tab-list" aria-label={t('report.evidence')}>
        {items.map(({ id, label, count }) => (
          <Tabs.Trigger key={id} className="k-tab" value={id}>{label} <span className="num">{num(count)}</span></Tabs.Trigger>
        ))}
      </Tabs.List>
      {items.map(({ id, content }) => <Tabs.Content key={id} value={id} className="k-tab-panel">{content}</Tabs.Content>)}
    </Tabs.Root>
  )
}

function PrimitiveEvidence({ d, idx }: Props) {
  const { t, lang, family } = useT()
  const byFamily = useMemo(() => {
    const groups = new Map<string, [string, number][]>()
    for (const [a, m] of Object.entries(d.primitives)) {
      const al = idx.algoById.get(a)
      const family = al?.family ?? 'Other'
      const entries = groups.get(family) ?? []
      entries.push([a, m])
      groups.set(family, entries)
    }
    for (const list of groups.values()) list.sort((x, y) => y[1] - x[1])
    return [...groups].sort((a, b) => b[1].length - a[1].length)
  }, [d, idx])
  const compsFor = (algo: string) => d.components.filter((c) => c.algos.includes(algo))
  const claimsFor = (algo: string) => d.claims.filter((c) => c.algo_id === algo)
  if (!byFamily.length) return <p className="muted">{t('metric.none')}</p>
  return byFamily.map(([fam, list]) => (
    <div className="family-block" key={fam}>
      <h3>{family(fam)}<span className="muted num small">{list.length}</span></h3>
      <Accordion items={list.map(([a, m]) => {
        const al = idx.algoById.get(a)
        return {
          value: a,
          head: <span className="acc-head"><strong>{al?.name ?? a}</strong><QuantumChip q={al?.quantum ?? 'unknown'} /><EvidenceChips mask={m} /></span>,
          body: () => <>
            <a className="ent" href={href(lang, 'primitive', a)}>{al?.name ?? a} →</a>
            <EvidenceList comps={compsFor(a)} claims={claimsFor(a)} idx={idx} d={d} />
          </>,
        }
      })} />
    </div>
  ))
}

function EvidenceList({ comps, claims, idx, d }: { comps: Component[]; claims: ProjectDetail['claims']; idx: Indexed; d: ProjectDetail }) {
  const { t, num } = useT()
  const mode = useStore((s) => s.mode)
  return (
    <div className="evidence-list">
      {claims.map((c, i) => (
        <div className="evidence-item" key={`c${i}`} style={{ ['--c' as string]: 'var(--ev-claim)' }}>
          <span className="tag">{t(c.source_type === 'manual_review' ? 'report.manual' : 'ev.claim')}</span>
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

function RepoList({ d }: { d: ProjectDetail }) {
  const { t, num } = useT()
  return (
    <table className="table repo-table">
      <thead><tr>
        <th>{t('kind.repo')}</th><th>{t('rc.purpose')}</th><th>{t('p.lang')}</th><th>{t('p.status')}</th>
        <th>{t('p.commit')}</th>
      </tr></thead>
      <tbody>{d.repos.map((r) => {
        const state = r.archived ? 'archived' : !r.reachable ? 'gone' : null
        return (
          <tr key={r.id} className={state ? 'repo-dead' : undefined}>
            <td>
              <a className="cell-strong" href={r.url}>{r.url.replace('https://github.com/', '')}</a>
              {r.stars ? <span className="faint small"> · ★ {num(r.stars)}</span> : null}
              <div className="muted small">{t('p.role')} · {r.role}</div>
              {r.notes && <div className="faint small">{r.notes}</div>}
            </td>
            <td data-label={t('rc.purpose')}>{t(`purpose.${r.purpose}`)}</td>
            <td data-label={t('p.lang')} className="muted">{r.lang ?? '—'}</td>
            <td data-label={t('p.status')}>{state ? <span className="chip" style={{ ['--c' as string]: 'var(--q-grover)' }}>{t(`repo.${state}`)}</span> : null}
              <div className="muted small">{t(`scan.${r.status ?? 'none'}`)}</div></td>
            <td data-label={t('p.commit')} className="mono small">{r.commit ? <a href={`${r.url}/tree/${r.commit}`}>{r.commit.slice(0, 12)}</a> : '—'}</td>
          </tr>
        )
      })}</tbody>
    </table>
  )
}

function Sources({ d, idx }: Props) {
  const { t, num } = useT()
  const detections = d.components.filter((c) => c.kind === 'onchain')
  const targets = new Set(detections.flatMap((c) => c.targets))
  const scanned = d.repos.every((r) => r.status === 'complete' || r.status === 'no_manifest')
    && d.onchain.length > 0 && d.onchain.every((o) => targets.has(o.target_id))
  return (
    <div className="report-sources">
      <p className="report-note">{d.code_scanned ? t(scanned ? 'p.scanned' : 'p.sourceOnly') : t('p.notScanned')}</p>
      {d.repos.length > 0 && <>
        <h3>{t('p.repos')} · {num(d.repos.length)}</h3>
        <div className="repo-scroll"><RepoList d={d} /></div>
      </>}
      {d.onchain.length > 0 && <>
        <h3>{t('p.onchain')} · {num(d.onchain.length)}</h3>
        <ul className="plain-list">
          {d.onchain.map((o) => {
            const rows = detections.flatMap((c) => c.details.filter((x) => x.target === o.target_id).map((x) => ({ c, x })))
            return (
              <li key={o.target_id}>
                <strong>{o.target_id.split('/')[1] ?? o.target_id}</strong> · {o.chain} · {o.role}
                <div className="mono small">{o.address}</div>
                <a className="small" href={o.source_url}>{hostOf(o.source_url)} ↗</a>
                <h4>{t('report.detections')} · {num(rows.length)}</h4>
                {rows.map(({ c, x }, i) => {
                  const { kind, name } = componentLabel(c)
                  return (
                    <div className="report-detection" key={i}>
                      <strong>{t(`kind.${kind}`)} · {name}</strong> · {x.role} · #{x.block}
                      <div className="mono small">{x.address}</div>
                      <div className="snippet">{x.detail}</div>
                    </div>
                  )
                })}
              </li>
            )
          })}
        </ul>
      </>}
      {d.reach[0] + d.reach[1] + (d.reach_unknown ?? 0) > 0 && <p className="muted small">{t('p.reach', { a: d.reach[0], b: d.reach[1] })}{!!d.reach_unknown && t('p.unknown', { n: d.reach_unknown })}</p>}
      {!!d.entry_findings?.length && <details>
        <summary>{t('p.entryFindings', { n: num(d.entry_findings.length) })}</summary>
        <ul className="plain-list">
          {d.entry_findings.map((f, i) => <li key={i}>
            <a className="mono small" href={f.url}>{f.path}:{f.line}</a>
            <div>{idx.algoById.get(f.algo_id)?.name ?? f.algo_id} · {f.scope} · {t(f.reachable === null ? 'p.unresolved' : f.reachable ? 'p.reached' : 'p.unreached')}</div>
            {f.entry_unit && <div className="mono muted small">{f.entry_unit}</div>}
          </li>)}
        </ul>
      </details>}
    </div>
  )
}

function Claims({ d, idx }: Props) {
  const { t, lang } = useT()
  if (!d.claims.length) return <p className="muted">{t('p.noClaims')}</p>
  return (
    <>
      <p className="report-note">{t('report.matchNote')}</p>
      <ul className="plain-list">
        {d.claims.map((c, i) => {
          const mask = d.primitives[c.algo_id] ?? 0
          const match = mask & EV.source ? 'match' : mask & EV.onchain ? 'chain' : 'unverified'
          return (
            <li key={i}>
              <a className="cell-strong" href={href(lang, 'primitive', c.algo_id)}>{idx.algoById.get(c.algo_id)?.name ?? c.algo_id}</a>
              <span className={`chip claim-${match}`}>{t(`report.${match}`)}</span>
              <div className="muted small">{c.source_type === 'official_docs' ? t('report.official') : c.source_type === 'manual_review' ? t('report.manual') : c.source_type} · {c.usage_context}</div>
              {c.verbatim_quote && <blockquote className="quote">“{c.verbatim_quote}”</blockquote>}
              {c.notes && <p className="small muted">{c.notes}</p>}
              <a className="small" href={c.evidence_url}>{c.evidence_url}</a>
            </li>
          )
        })}
      </ul>
    </>
  )
}
