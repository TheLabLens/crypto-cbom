import { ProjectName } from '../components/ProjectLogo'
import { useEffect, useState } from 'react'
import { AUDIENCES, type Audience, type Example, type Target } from '../audiences'
import { GradeBadge } from '../components/report'
import { Notice, PageHead, QuantumChip, useAsync } from '../components/ui'
import { libName, loadIndexed, loadLibs } from '../data'
import { useT, type Lang } from '../i18n'
import { href, navigate } from '../router'

/** Link of an audience step target; `hash` becomes ?section=<id> because the route lives in the URL hash. */
export function targetHref(lang: Lang, to: Target): string {
  if (to.page === 'external') return to.url ?? '#'
  const query = { ...(to.query ?? {}), ...(to.hash ? { section: to.hash } : {}) }
  return href(lang, to.page, to.id ?? '', Object.keys(query).length ? query : undefined)
}

/** One row per audience path: title, question, the first two steps and the step count (design §3.7; paths hub and home page). */
export function AudienceIndex() {
  const { t, lang } = useT()
  return (
    <table className="table index-table">
      <thead>
        <tr><th className="ix-num">#</th><th>{t('paths.col.who')}</th><th>{t('paths.col.q')}</th><th>{t('paths.start')}</th><th className="r ix-count">{t('paths.steps')}</th></tr>
      </thead>
      <tbody>
        {AUDIENCES.map((a, i) => (
          <tr key={a.id}>
            <td className="ix-num mono faint">{String(i + 1).padStart(2, '0')}</td>
            <td className="ix-title"><a href={href(lang, 'for', a.id)} data-testid={`aud-${a.id}`}><span className="ix-icon" aria-hidden="true">{a.icon}</span>{t(`aud.${a.id}.title`)}</a></td>
            <td className="ix-q muted">{t(`aud.${a.id}.q`)}</td>
            <td className="ix-steps small">
              {a.steps.slice(0, 2).map((s) => {
                const ext = s.to.page === 'external'
                return (
                  <a key={s.key} href={targetHref(lang, s.to)} {...(ext ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                    {t(`aud.${a.id}.step.${s.key}`)}{ext && <span aria-hidden="true"> ↗</span>}
                  </a>
                )
              })}
            </td>
            <td className="r ix-count" title={t('paths.steps.n', { n: a.steps.length })}><span className="num">{a.steps.length}</span></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// The route key includes the id, so replacing for/<unknown> with for remounts the page; the id is handed over here.
let handedOver: string | null = null

export default function PathsPage({ id }: { id: string }) {
  const { t, lang } = useT()
  const audience = AUDIENCES.find((a) => a.id === id)
  const [unknown] = useState<string | null>(() => { const u = id && !audience ? id : handedOver; handedOver = null; return u })
  useEffect(() => {
    if (id && !audience) { handedOver = id; navigate(href(lang, 'for'), true) }
  }, [id, audience, lang])
  if (!audience) {
    return (
      <div className="page">
        <PageHead kicker={t('paths.kicker')} title={t('page.for')} lede={t('paths.lede')} />
        {unknown && <Notice>{t('paths.unknown', { id: unknown })}</Notice>}
        <section className="section first"><AudienceIndex /></section>
      </div>
    )
  }
  return <PathView a={audience} />
}

function PathView({ a }: { a: Audience }) {
  const { t, lang, num, category, family } = useT()
  const idx = useAsync(loadIndexed, [])
  const needLibs = a.examples.some((e) => e.kind === 'library')
  const libs = useAsync(() => (needLibs ? loadLibs() : Promise.resolve([])), [needLibs])
  const names = new Map<string, string>()
  for (const p of idx.data?.summary.projects ?? []) names.set(`project:${p.id}`, p.name)
  for (const al of idx.data?.summary.algorithms ?? []) names.set(`primitive:${al.id}`, al.name)
  for (const l of libs.data ?? []) names.set(`library:${l.id}`, l.name || libName(l.id))
  // Examples missing from the current data are skipped, so a catalogue change cannot produce a broken link.
  const examples = a.examples.filter((e) => names.has(`${e.kind}:${e.id}`))
  // Facts per example kind (design §5.2): project → type, grade, R; library → ecosystem, production dependents; primitive → family, quantum, projects.
  const facts = (e: Example) => {
    if (e.kind === 'project') {
      const p = idx.data!.projectById.get(e.id)!
      const s = idx.data!.scores.get(e.id)
      return <span className="ex-fact-row"><span>{category(p.category)}</span><GradeBadge grade={s?.grade ?? null} scope={s?.scope} size="sm" />
        <span>{t('tbl.risk')} <span className="num">{s?.status === 'unscored' || !s ? '—' : s.r.toFixed(1)}</span></span></span>
    }
    if (e.kind === 'library') {
      const l = (libs.data ?? []).find((x) => x.id === e.id)!
      return <span className="ex-fact-row"><span className="mono">{l.eco}</span><span>{fill(t('paths.fact.deps'), l.projects.length)}</span></span>
    }
    const al = idx.data!.algoById.get(e.id)!
    return <span className="ex-fact-row"><span>{family(al.family)}</span><QuantumChip q={al.quantum} /><span>{fill(t('paths.fact.projects'), al.projects)}</span></span>
  }
  // "{n} …" template with the count rendered as a .num span.
  const fill = (template: string, n: number) => template.split('{n}').flatMap((part, i) => (i ? [<span key={i} className="num">{num(n)}</span>, part] : [part]))
  const targetLabel = (to: Target) => {
    if (to.page === 'external') { try { return new URL(to.url ?? '').host } catch { return '' } }
    const kind = ({ project: 'kind.project', primitive: 'kind.primitive', library: 'kind.library', lens: 'page.lenses' } as Record<string, string>)[to.page]
    return t(kind ?? `page.${to.page}`)
  }
  return (
    <div className="page path-page">
      <PageHead kicker={t('paths.kicker')} title={t(`aud.${a.id}.title`)} lede={t(`aud.${a.id}.lede`)}>
        <p className="path-q">{t(`aud.${a.id}.q`)}</p>
      </PageHead>
      {a.section && (
        <a className="path-section" href={href(lang, a.section)} data-testid="path-section">
          <span>{t('paths.section', { title: t(`page.${a.section}`) })}</span><span className="arrow" aria-hidden="true">→</span>
        </a>
      )}
      <section className="section first">
        <h2 className="sub-h">{t('paths.steps')}</h2>
        <ol className="path-steps">
          {a.steps.map((s, i) => {
            const ext = s.to.page === 'external'
            return (
              <li key={s.key}>
                <a className="path-row" href={targetHref(lang, s.to)} data-testid={s.testid}
                  {...(ext ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                  <span className="path-num mono">{String(i + 1).padStart(2, '0')}</span>
                  <span className="path-text">
                    <span className="path-title">{t(`aud.${a.id}.step.${s.key}`)}</span>
                    <span className="muted small">{t(`aud.${a.id}.step.${s.key}.d`)}</span>
                  </span>
                  <span className="path-target mono small faint">{targetLabel(s.to)}</span>
                  <span className="arrow" aria-hidden="true">{ext ? '↗' : '→'}</span>
                </a>
              </li>
            )
          })}
        </ol>
      </section>
      {examples.length > 0 && (
        <section className="section">
          <h2 className="sub-h">{t('paths.examples')}</h2>
          <table className="table example-table">
            <thead><tr><th>{t('paths.col.kind')}</th><th>{t('paths.col.name')}</th><th>{t('paths.col.facts')}</th></tr></thead>
            <tbody>
              {examples.map((e) => (
                <tr key={e.id}>
                  <td className="ex-kind faint small">{t(`kind.${e.kind}`)}</td>
                  <td className="ex-name"><a href={href(lang, e.kind, e.id)} data-testid={`example-${e.id}`}>
                    {e.kind === 'project' ? <ProjectName id={e.id} name={names.get(`project:${e.id}`) ?? e.id} /> : names.get(`${e.kind}:${e.id}`)}
                  </a></td>
                  <td className="ex-facts small">{facts(e)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <section className="section">
        <h2 className="sub-h">{t('paths.others')}</h2>
        <div className="chip-row">
          {AUDIENCES.filter((o) => o.id !== a.id).map((o) => (
            <a key={o.id} className="chip" style={{ ['--c' as string]: 'var(--text-2)' }} href={href(lang, 'for', o.id)}>{o.icon} {t(`aud.${o.id}.title`)}</a>
          ))}
        </div>
      </section>
    </div>
  )
}
