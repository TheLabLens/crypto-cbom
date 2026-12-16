import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ProjectPicker } from '../components/ProjectPicker'
import { eventName, GradeBadge } from '../components/report'
import { Loading, Notice, PageHead, useAsync, useMedia } from '../components/ui'
import { Markup } from '../components/Term'
import { EV, libName, loadIndexed, loadProject, reload, type Indexed, type ProjectDetail } from '../data'
import { useT } from '../i18n'
import { MAX_COMPARE, parseCompareIds } from '../lib/compare'
import { PQ_IDS } from '../lib/pq'
import { href, navigate, useRoute } from '../router'
import { useStore } from '../store'

const PROD = EV.claim | EV.dep | EV.path | EV.source | EV.onchain | EV.search
type Slot = { data?: ProjectDetail; error?: Error }

export default function ComparePage() {
  const { data, error } = useAsync(loadIndexed, [])
  if (!data) return <Loading error={error} />
  return <CompareView idx={data} />
}

function CompareView({ idx }: { idx: Indexed }) {
  const { t, lang } = useT()
  const { query } = useRoute()
  const known = useMemo(() => new Set(idx.summary.projects.map((p) => p.id)), [idx])
  const parsed = useMemo(() => parseCompareIds(query.get('ids'), known), [query, known])
  const [dropped, setDropped] = useState<string[]>([])
  const ids = parsed.ids
  const setIds = (next: string[]) => navigate(href(lang, 'compare', '', next.length ? { ids: next.join(',') } : undefined), true)
  useEffect(() => {
    if (!parsed.dropped.length) return
    setDropped(parsed.dropped)
    navigate(href(lang, 'compare', '', parsed.ids.length ? { ids: parsed.ids.join(',') } : undefined), true)
  }, [parsed, lang])
  const [slots, setSlots] = useState<Record<string, Slot>>({})
  const key = ids.join(',')
  useEffect(() => {
    let live = true
    for (const id of ids) {
      if (slots[id]?.data) continue
      loadProject(id).then((d) => live && setSlots((s) => ({ ...s, [id]: { data: d } })), (e) => live && setSlots((s) => ({ ...s, [id]: { error: e } })))
    }
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  const retry = (id: string) => {
    setSlots((s) => ({ ...s, [id]: {} }))
    reload<ProjectDetail>(`project/${encodeURIComponent(id)}.json`).then((d) => setSlots((s) => ({ ...s, [id]: { data: d } })), (e) => setSlots((s) => ({ ...s, [id]: { error: e } })))
  }
  const picker = (
    <ProjectPicker idx={idx} label={t('cmp.add')} disabled={ids} off={ids.length >= MAX_COMPARE}
      onPick={(id) => { setDropped([]); setIds([...ids, id]) }} />
  )
  return (
    <div className="page wide compare-page">
      <PageHead kicker={t('nav.catalog')} title={t('page.compare')} lede={t('cmp.lede')}>
        <div className="head-actions">{picker}</div>
      </PageHead>
      {dropped.length > 0 && <Notice>{t('cmp.dropped', { list: dropped.join(lang === 'zh' ? '、' : ', ') })}</Notice>}
      {ids.length < 2
        ? <section className="section first"><Notice>{t('cmp.needTwo')}</Notice></section>
        : <CompareTable idx={idx} ids={ids} slots={slots} onRemove={(id) => setIds(ids.filter((x) => x !== id))} onRetry={retry} />}
    </div>
  )
}

interface Col { id: string; slot: Slot; shor: string[]; pq: string[]; single: string[] }

function CompareTable({ idx, ids, slots, onRemove, onRetry }: {
  idx: Indexed; ids: string[]; slots: Record<string, Slot>; onRemove: (id: string) => void; onRetry: (id: string) => void
}) {
  const { t, lang, category, num } = useT()
  const mode = useStore((s) => s.mode)
  const narrow = useMedia('(max-width: 859px)')
  const cols: Col[] = ids.map((id) => {
    const d = slots[id]?.data
    const f = d?.score?.factors ?? []
    const shor = [...new Set(f.filter((x) => x.dim === 'Q').flatMap((x) => x.algos))].filter((a) => idx.algoById.get(a)?.quantum === 'vulnerable_shor')
    const masks = idx.masks.get(id) ?? new Map<string, number>()
    const pq = [...masks].filter(([a, m]) => PQ_IDS.has(a) && m & PROD).map(([a]) => a)
    const single = [...new Set(f.filter((x) => x.dim === 'S' && x.delta > 0 && x.lib).map((x) => x.lib!))]
    return { id, slot: slots[id] ?? {}, shor, pq, single }
  })
  const count = (get: (c: Col) => string[]) => {
    const n = new Map<string, number>()
    for (const c of cols) for (const x of get(c)) n.set(x, (n.get(x) ?? 0) + 1)
    return n
  }
  const shorN = count((c) => c.shor), singleN = count((c) => c.single)
  const sharedShor = [...shorN].filter(([, n]) => n >= 2).map(([a]) => a)
  const sharedLib = [...singleN].filter(([, n]) => n >= 2).map(([l]) => l)
  const algoName = (a: string) => idx.algoById.get(a)?.name ?? a
  const items = (list: string[], shared: Map<string, number>, render: (x: string) => ReactNode) => list.length
    ? <span className="cmp-items">{list.map((x) => (
        <span key={x} className={`chip${(shared.get(x) ?? 0) >= 2 ? ' cmp-shared' : ''}`} style={{ ['--c' as string]: (shared.get(x) ?? 0) >= 2 ? 'var(--accent)' : 'var(--text-2)' }}>
          {render(x)}{(shared.get(x) ?? 0) >= 2 && <b className="cmp-shared-tag">{t('cmp.shared')}</b>}
        </span>
      ))}</span>
    : <span className="faint">—</span>
  const fmt = (v: number) => (Number.isInteger(v) ? num(v) : v.toFixed(1))
  const head = (c: Col) => {
    const p = idx.projectById.get(c.id)!
    const s = c.slot.data?.score ?? null
    const unscored = !s || s.status === 'unscored'
    return (
      <div className="cmp-head" data-testid="compare-column">
        <div className="cmp-head-top">
          <a className="cell-strong" href={href(lang, 'project', c.id)}>{p.name}</a>
          <button type="button" className="cmp-remove" aria-label={t('cmp.remove', { name: p.name })} onClick={() => onRemove(c.id)}>×</button>
        </div>
        <span className="faint small">{category(p.category)}</span>
        <div className="cmp-grade">
          <GradeBadge grade={s?.grade ?? null} scope={s?.scope} size="md" />
          <span className="cmp-r"><span className="num">{!unscored && s ? fmt(s.r) : '—'}</span><span className="faint small">{t('dim.r')}</span></span>
        </div>
      </div>
    )
  }
  const cell = (c: Col, render: (d: ProjectDetail) => ReactNode) => {
    if (c.slot.error) return <div className="cmp-error"><span className="small">{t('cmp.failed')}: {c.slot.error.message}</span><button type="button" className="btn" onClick={() => onRetry(c.id)}>{t('cmp.retry')}</button></div>
    if (!c.slot.data) return <span className="scanline cmp-loading" aria-hidden="true" />
    return render(c.slot.data)
  }
  const rows: { key: string; label: string; render: (d: ProjectDetail, c: Col) => ReactNode }[] = [
    { key: 'grade', label: t('cmp.row.grade'), render: (d) => {
      const s = d.score
      const sentence = s?.status === 'scored' ? s.explanations[lang]?.grade?.[0] : null
      return <span className="small">{sentence ? <Markup text={sentence} /> : t(s ? `status.${s.status}` : 'status.unscored')}{s?.scope === 'sdk_only' && <span className="faint"> {t('scope.sdk_only.d')}</span>}</span>
    } },
    { key: 'risk', label: t('cmp.row.risk'), render: (d) => {
      const s = d.score
      if (!s || s.status === 'unscored') return <span className="faint">—</span>
      return (
        <span className="cmp-dims">
          {([['q', s.q, 'var(--q-shor)'], ['s', s.s, 'var(--ev-dep)'], ['f', s.f, 'var(--ev-search)']] as const).map(([k, v, color]) => (
            <span key={k} className="cmp-dim">
              <span className="small">{t(`dim.${k}`)}{mode === 'expert' && <span className="dim-key mono">{k.toUpperCase()}</span>}</span>
              <span className="dim-track"><span className="dim-fill" style={{ background: color, transform: `scaleX(${Math.min(1, v / 100)})`, transformOrigin: 'left' }} /></span>
              <span className="num small">{fmt(v)}</span>
            </span>
          ))}
          <span className="faint small">{t('cmp.coverage', { c: fmt(s.c) })}</span>
        </span>
      )
    } },
    { key: 'events', label: t('cmp.row.events'), render: (d) => {
      const f = (d.score?.factors ?? []).filter((x) => x.dim !== 'C' && x.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 3)
      return f.length ? <ol className="cmp-events">{f.map((x) => <li key={`${x.dim}${x.event}`} className="small">{eventName(x, idx, t)} <span className="faint num">+{x.delta.toFixed(1)}</span></li>)}</ol> : <span className="faint small">{t('act.none')}</span>
    } },
    { key: 'shor', label: t('cmp.row.shor'), render: (_d, c) => items(c.shor, shorN, (a) => <a href={href(lang, 'primitive', a)}>{algoName(a)}</a>) },
    { key: 'pq', label: t('cmp.row.pq'), render: (_d, c) => items(c.pq, new Map(), (a) => <a href={href(lang, 'primitive', a)}>{algoName(a)}</a>) },
    { key: 'single', label: t('cmp.row.single'), render: (_d, c) => items(c.single, singleN, (l) => <a href={href(lang, 'library', l)}>{libName(l)}</a>) },
  ]
  const common = (sharedShor.length || sharedLib.length)
    ? <span className="cmp-items">{sharedShor.map((a) => <a key={a} className="chip cmp-shared" style={{ ['--c' as string]: 'var(--accent)' }} href={href(lang, 'primitive', a)}>{algoName(a)}</a>)}
        {sharedLib.map((l) => <a key={l} className="chip cmp-shared" style={{ ['--c' as string]: 'var(--accent)' }} href={href(lang, 'library', l)}>{libName(l)}</a>)}</span>
    : <span className="faint small">{t('cmp.commonNone')}</span>
  if (narrow) {
    return (
      <section className="section first">
        <div className="cmp-common-row"><span className="tag">{t('cmp.common')}</span>{common}</div>
        <div className="cmp-cards">
          {cols.map((c) => (
            <article key={c.id} className="cmp-card">
              {head(c)}
              {rows.map((r) => <div key={r.key} className="cmp-card-row"><span className="tag">{r.label}</span>{cell(c, (d) => r.render(d, c))}</div>)}
            </article>
          ))}
        </div>
      </section>
    )
  }
  return (
    <section className="section first">
      <div className="cmp-grid" style={{ gridTemplateColumns: `160px repeat(${cols.length}, minmax(0, 1fr))` }}>
        <div className="cmp-label" />
        {cols.map((c) => <div key={c.id} className="cmp-cell cmp-cell-head">{head(c)}</div>)}
        <div className="cmp-label">{t('cmp.common')}</div>
        <div className="cmp-cell cmp-common" style={{ gridColumn: `span ${cols.length}` }}>{common}</div>
        {rows.map((r) => (
          <div key={r.key} className="cmp-row" style={{ display: 'contents' }}>
            <div className="cmp-label">{r.label}</div>
            {cols.map((c) => <div key={c.id} className="cmp-cell">{cell(c, (d) => r.render(d, c))}</div>)}
          </div>
        ))}
      </div>
    </section>
  )
}
