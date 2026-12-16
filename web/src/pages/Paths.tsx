import { useEffect, useState } from 'react'
import { AUDIENCES, type Audience, type Target } from '../audiences'
import { Notice, PageHead, Reveal, useAsync } from '../components/ui'
import { libName, loadIndexed, loadLibs } from '../data'
import { useT, type Lang } from '../i18n'
import { href, navigate } from '../router'

/** Link of an audience step target; `hash` becomes ?section=<id> because the route lives in the URL hash. */
export function targetHref(lang: Lang, to: Target): string {
  if (to.page === 'external') return to.url ?? '#'
  const query = { ...(to.query ?? {}), ...(to.hash ? { section: to.hash } : {}) }
  return href(lang, to.page, to.id ?? '', Object.keys(query).length ? query : undefined)
}

/** Card linking to one audience path (paths hub and home page). */
export function AudienceCard({ a, index }: { a: Audience; index?: number }) {
  const { t, lang } = useT()
  return (
    <a className="aud-card" href={href(lang, 'for', a.id)} data-testid={`aud-${a.id}`}>
      <span className="aud-icon" aria-hidden="true">{a.icon}</span>
      <span className="aud-title">{t(`aud.${a.id}.title`)}<span className="arrow">→</span></span>
      <span className="aud-q muted small">{t(`aud.${a.id}.q`)}</span>
      {index != null && <span className="aud-num mono faint" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>}
    </a>
  )
}

export function AudienceGrid() {
  return (
    <div className="aud-grid">
      {AUDIENCES.map((a, i) => <Reveal key={a.id} delay={Math.min(i, 8) * 0.03}><AudienceCard a={a} index={i} /></Reveal>)}
    </div>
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
        <section className="section first"><AudienceGrid /></section>
      </div>
    )
  }
  return <PathView a={audience} />
}

function PathView({ a }: { a: Audience }) {
  const { t, lang } = useT()
  const idx = useAsync(loadIndexed, [])
  const needLibs = a.examples.some((e) => e.kind === 'library')
  const libs = useAsync(() => (needLibs ? loadLibs() : Promise.resolve([])), [needLibs])
  const names = new Map<string, string>()
  for (const p of idx.data?.summary.projects ?? []) names.set(`project:${p.id}`, p.name)
  for (const al of idx.data?.summary.algorithms ?? []) names.set(`primitive:${al.id}`, al.name)
  for (const l of libs.data ?? []) names.set(`library:${l.id}`, l.name || libName(l.id))
  // Examples missing from the current data are skipped, so a catalogue change cannot produce a broken link.
  const examples = a.examples.filter((e) => names.has(`${e.kind}:${e.id}`))
  return (
    <div className="page path-page">
      <PageHead kicker={t('paths.kicker')} title={t(`aud.${a.id}.title`)} lede={t(`aud.${a.id}.lede`)}>
        <p className="path-q">{t(`aud.${a.id}.q`)}</p>
      </PageHead>
      <section className="section first">
        <h2 className="sub-h">{t('paths.steps')}</h2>
        <ol className="path-steps">
          {a.steps.map((s, i) => {
            const ext = s.to.page === 'external'
            return (
              <li key={s.key}>
                <Reveal delay={i * 0.05}>
                  <a className="path-step" href={targetHref(lang, s.to)} data-testid={s.testid}
                    {...(ext ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                    <span className="path-num mono">{String(i + 1).padStart(2, '0')}</span>
                    <span className="path-text">
                      <span className="path-title">{t(`aud.${a.id}.step.${s.key}`)}</span>
                      <span className="muted small">{t(`aud.${a.id}.step.${s.key}.d`)}</span>
                    </span>
                    <span className="arrow" aria-hidden="true">{ext ? '↗' : '→'}</span>
                  </a>
                </Reveal>
              </li>
            )
          })}
        </ol>
      </section>
      {examples.length > 0 && (
        <section className="section">
          <h2 className="sub-h">{t('paths.examples')}</h2>
          <div className="chip-row">
            {examples.map((e) => (
              <a key={e.id} className="chip example-chip" style={{ ['--c' as string]: 'var(--accent)' }} href={href(lang, e.kind, e.id)} data-testid={`example-${e.id}`}>
                <span className="faint small">{t(`kind.${e.kind}`)}</span>{names.get(`${e.kind}:${e.id}`)}
              </a>
            ))}
          </div>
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
