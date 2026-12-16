import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import { CopyButton } from '../components/CopyButton'
import { Panel } from '../components/Panel'
import { SplitView } from '../components/SplitView'
import { Term } from '../components/Term'
import { Loading, Notice, PageHead, useAsync, useMedia } from '../components/ui'
import { loadGlossary, loadIndexed } from '../data'
import { useT } from '../i18n'
import { href, navigate, termHref, useRoute } from '../router'

const TOPICS = ['basics', 'quantum', 'structure', 'evidence', 'scoring']

/** Glossary as a list and a detail pane (design §5.4). The selection lives in ?term=, so selecting keeps the page (and the search) mounted. */
export default function GlossaryPage({ id }: { id: string }) {
  const terms = useAsync(loadGlossary, [])
  const idx = useAsync(loadIndexed, [])
  const { t, lang, num } = useT()
  const { query } = useRoute()
  const phone = useMedia('(max-width: 859px)')
  const [q, setQ] = useState('')
  const [unknown, setUnknown] = useState<string | null>(null)
  // Older links use glossary/<id>; rewrite them to the query form once at entry.
  useEffect(() => { if (id) navigate(termHref(lang, id), true) }, [id, lang])
  const raw = query.get('term')
  const byId = useMemo(() => new Map((terms.data ?? []).map((g) => [g.id, g])), [terms.data])
  const valid = raw != null && raw.length <= 64 && byId.has(raw) ? raw : null
  useEffect(() => {
    if (!terms.data || raw == null || valid) return
    setUnknown(raw.slice(0, 64))
    navigate(href(lang, 'glossary'), true)
  }, [terms.data, raw, valid, lang])
  useEffect(() => { if (valid) setUnknown(null) }, [valid])
  const topics = useMemo(() => [...TOPICS, ...new Set((terms.data ?? []).map((g) => g.topic).filter((x) => !TOPICS.includes(x)))], [terms.data])
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const hit = (terms.data ?? []).filter((g) => !needle
      || [g.id, g.term.zh, g.term.en, g.short[lang], g.long[lang]].some((s) => s.toLowerCase().includes(needle)))
    return topics.flatMap((topic) => hit.filter((g) => g.topic === topic))
  }, [terms.data, q, lang, topics])
  if (id || !terms.data || !idx.data) return <Loading error={terms.error ?? idx.error} />
  // Desktop always shows a term (the requested one, else the first match); phones expand only a requested term.
  const inList = valid != null && list.some((g) => g.id === valid)
  const selected = phone ? valid : inList ? valid : list[0]?.id ?? null
  const g = selected ? byId.get(selected) : undefined
  const other = lang === 'zh' ? 'en' : 'zh'
  const pick = (key: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    navigate(termHref(lang, key), true)
  }
  const detail = g && (
    <Panel className="gl-detail" kicker={t(`gl.topic.${g.topic}`)} title={g.term[lang]} count={g.term[other]}
      actions={<CopyButton text={`${location.origin}${location.pathname}${termHref(lang, g.id)}`} label={t('gl.copyLink')} />}>
      <p className="gl-lede">{g.short[lang]}</p>
      <p className="gl-long">{g.long[lang]}</p>
      {!!g.algo_ids?.length && (
        <p className="small gl-refs"><span className="tag">{t('kind.primitive')}</span>
          {g.algo_ids.map((a) => <a key={a} className="ent" href={href(lang, 'primitive', a)}>{idx.data!.algoById.get(a)?.name ?? a}</a>)}
        </p>
      )}
      {!!g.see_also?.length && (
        <p className="small gl-refs"><span className="tag">{t('gl.see')}</span>
          {g.see_also.map((s) => <Term key={s} id={s} />)}
        </p>
      )}
    </Panel>
  )
  return (
    <div className="page">
      <PageHead kicker={t('nav.start')} title={t('page.glossary')} lede={t('gl.lede', { n: num(terms.data.length) })} />
      {unknown && <Notice>{t('gl.unknown', { id: unknown })}</Notice>}
      <SplitView
        toolbar={<>
          <input className="k-input" type="search" placeholder={t('gl.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('gl.search')} />
          <span className="faint small">{t('gl.count', { n: num(list.length) })}</span>
        </>}
        rows={list.map((x) => ({
          key: x.id, group: x.topic,
          node: (
            <a href={termHref(lang, x.id)} onClick={pick(x.id)} aria-current={x.id === selected ? 'true' : undefined}>
              <span className="cell-strong">{x.term[lang]}</span> <span className="faint small">{x.term[other]}</span>
            </a>
          ),
        }))}
        groupLabel={(topic) => t(`gl.topic.${topic}`)}
        selected={selected}
        detail={detail ?? null}
        empty={<p className="faint split-empty">{t('common.noResults')}</p>} />
    </div>
  )
}
