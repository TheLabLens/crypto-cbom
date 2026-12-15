import { useEffect, useMemo, useState } from 'react'
import { Accordion } from '../components/kit'
import { Term } from '../components/Term'
import { Loading, PageHead, useAsync } from '../components/ui'
import { loadGlossary, loadIndexed } from '../data'
import { useT } from '../i18n'
import { href } from '../router'

const TOPICS = ['basics', 'quantum', 'structure', 'evidence', 'scoring']

/** Glossary grouped by topic with search; glossary/:id opens and scrolls to that term. */
export default function GlossaryPage({ id }: { id: string }) {
  const terms = useAsync(loadGlossary, [])
  const idx = useAsync(loadIndexed, [])
  const { t, lang, num } = useT()
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (terms.data ?? []).filter((g) => !needle
      || [g.id, g.term.zh, g.term.en, g.short[lang], g.long[lang]].some((s) => s.toLowerCase().includes(needle)))
  }, [terms.data, q, lang])
  useEffect(() => {
    if (!id || !terms.data) return
    const el = document.getElementById(`term-${id}`)
    el?.scrollIntoView({ block: 'center' })
    el?.querySelector('button')?.focus({ preventScroll: true })
  }, [id, terms.data])
  if (!terms.data || !idx.data) return <Loading error={terms.error ?? idx.error} />
  const topics = [...TOPICS, ...new Set(terms.data.map((g) => g.topic).filter((x) => !TOPICS.includes(x)))]
  return (
    <div className="page">
      <PageHead kicker={t('nav.start')} title={t('page.glossary')} lede={t('gl.lede', { n: num(terms.data.length) })}>
        <div className="toolbar-row">
          <input className="k-input" type="search" placeholder={t('gl.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('gl.search')} />
          <span className="faint small">{t('gl.count', { n: num(list.length) })}</span>
        </div>
      </PageHead>
      {topics.map((topic) => {
        const items = list.filter((g) => g.topic === topic)
        if (!items.length) return null
        return (
          <section key={topic} className="section gl-topic">
            <div className="section-head"><div><span className="kicker">{t(`gl.topic.${topic}`)}</span><h2>{t(`gl.topic.${topic}.d`)}</h2></div></div>
            <Accordion key={`${topic}${id}`} defaultValue={id ? [id] : []} items={items.map((g) => ({
              value: g.id, id: `term-${g.id}`,
              head: <span className="gl-head"><span className="cell-strong">{g.term[lang]}</span><span className="faint small">{g.term[lang === 'zh' ? 'en' : 'zh']}</span><span className="muted small gl-short">{g.short[lang]}</span></span>,
              body: () => (
                <div className="gl-body">
                  <p>{g.long[lang]}</p>
                  {!!g.algo_ids?.length && (
                    <p className="small"><span className="tag">{t('kind.primitive')}</span>{' '}
                      {g.algo_ids.map((a) => <a key={a} className="ent" href={href(lang, 'primitive', a)} style={{ marginRight: 12 }}>{idx.data!.algoById.get(a)?.name ?? a}</a>)}
                    </p>
                  )}
                  {!!g.see_also?.length && (
                    <p className="small"><span className="tag">{t('gl.see')}</span>{' '}
                      {g.see_also.map((s) => <span key={s} style={{ marginRight: 12 }}><Term id={s} /></span>)}
                    </p>
                  )}
                </div>
              ),
            }))} />
          </section>
        )
      })}
      {!list.length && <p className="faint">{t('common.noResults')}</p>}
    </div>
  )
}
