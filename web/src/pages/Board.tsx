import { useEffect, useMemo, useRef, useState } from 'react'
import { Panel } from '../components/Panel'
import { GradeBadge, GradeStrip, eventName, keySentence } from '../components/report'
import { Markup } from '../components/Term'
import { Loading, Notice, useAsync } from '../components/ui'
import { MiniBar } from '../components/viz'
import {
  GRADES, gradeOfR, libName, loadIndexed, loadMethodology, loadProject,
  type ProjectDetail,
} from '../data'
import { useT } from '../i18n'
import { replacementKind, replacementLabelKey } from '../lib/pq'
import { buildBoardModel, derivePostureTags, matchesBoardFilter, type EntityHighlight, type FilterId } from '../lib/board'
import { droppedText, useValidatedQuery } from '../components/useFilters'
import { href, navigate } from '../router'
import { useStore } from '../store'
import { palette } from '../theme'
import './board.css'

const QUICK_BENCHMARKS = ['ethereum', 'bitcoin', 'solana', 'aave-v3', 'aptos', 'binance', 'zksync-era']
const RULER_SAMPLES = ['algorand', 'bitcoin', 'solana', 'ethereum', 'aave-v3', 'zksync-era', 'arbitrum']
const filters: FilterId[] = ['all', 'high', 'low', 'pqc', 'math', 'sdk']
const views = ['type', 'grade']
const tabs = ['math', 'shor', 'pqc']

function ShareBar({ count, total, color }: { count: number; total: number; color: string }) {
  return <div className="bd-kpi-bar" title={`${count} / ${total}`}>
    <span style={{ width: `${total ? count * 100 / total : 0}%`, background: color }} />
  </div>
}

export default function BoardPage() {
  const { data: idx, error } = useAsync(loadIndexed, [])
  const { data: meth } = useAsync(loadMethodology, [])
  const { t, lang, category, num: format, pct } = useT()
  const theme = useStore((s) => s.theme)
  const mode = useStore((s) => s.mode)
  const num = (n: number) => Number.isFinite(n) ? format(n) : '—'
  const pal = palette(theme)
  const allowed = useMemo(() => idx ? {
    filter: new Set(filters), view: new Set(views), tab: new Set(tabs), focus: new Set(idx.projectById.keys()),
  } : null, [idx])
  const { query, dropped, clearDropped } = useValidatedQuery('board', '', allowed)
  const filter = (query.get('filter') ?? 'all') as FilterId
  const view = query.get('view') ?? 'type'
  const threatTab = query.get('tab') ?? 'math'
  const selectedId = query.get('focus') ?? 'ethereum'
  function update(params: Record<string, string>) {
    clearDropped()
    navigate(href(lang, 'board', '', { ...Object.fromEntries(query), ...params }), true)
  }

  const [search, setSearch] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [gapSearch, setGapSearch] = useState('')
  const [entity, setEntity] = useState<EntityHighlight | null>(null)
  const mapRef = useRef<HTMLElement>(null)
  const [detail, setDetail] = useState<{ id: string; data?: ProjectDetail }>()
  const inspectorRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!idx) return
    const target = idx.projectById.has(selectedId) ? selectedId : (idx.summary.projects[0]?.id ?? '')
    if (!target) return
    let live = true
    loadProject(target).then(
      (d) => { if (live) setDetail({ id: target, data: d }) },
      () => { if (live) setDetail({ id: target }) },
    )
    return () => { live = false }
  }, [idx, selectedId])

  const model = useMemo(() => idx && buildBoardModel(idx), [idx])
  if (!idx || !model?.enriched.length) return <Loading error={error} />

  const counts: Record<string, number> = { ...idx.summary.counts, projects: model.enriched.length }
  const snapDate = idx.summary.generated_at?.slice(0, 16).replace('T', ' ') ?? '—'
  const version = idx.summary.grading?.scoring_version ?? '—'
  const bench = meth?.bench?.tracks?.['T2+T3 source (confirmed)']?.total
  const precisionPct = pct(bench?.precision_reviewed)
  const activeEntry = model.byId.get(selectedId) ?? model.enriched[0]
  const activeDetail = detail?.id === activeEntry.p.id ? detail.data : undefined
  const activeScore = activeDetail?.score

  const scroll = (el: HTMLElement | null) => requestAnimationFrame(() => el?.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    block: 'start',
  }))
  function selectProject(id: string, origin: 'below' | 'tile' | 'quick' = 'below') {
    update({ focus: id })
    // A sticky inspector's visual offset changes during scrolling. Target its fixed grid origin on desktop.
    if (window.innerWidth <= 1080) {
      if (origin !== 'quick') scroll(inspectorRef.current)
    } else if (origin === 'below') scroll(mapRef.current)
  }
  function highlight(kind: EntityHighlight['kind'], id: string, ids: string[]) {
    return <button className="bd-pmini bd-highlight" onClick={() => {
      setEntity({ kind, id, projects: new Set(ids) })
      setSearch('')
      update({ filter: 'all' })
      scroll(mapRef.current)
    }}>{t('bd.highlight')}</button>
  }
  const matches = new Set(model.enriched.filter(e => matchesBoardFilter(e, filter, search, entity)))
  // Lens reasons arrive as Chinese text in both languages. Keep the primitive suffix intact.
  const gapQuery = gapSearch.trim().toLowerCase()
  const gapRows = model.gaps.map(([id, raw]) => ({
    id, entry: model.byId.get(id), reason: raw.replace(/^仅见代码依赖/, t('bd.codeOnly')),
  })).filter(({ id, entry, reason }) =>
    [id, entry?.p.name, reason, category(entry?.p.category ?? '')].some(v => v?.toLowerCase().includes(gapQuery)))
  const visibleGaps = gapQuery || showAll ? gapRows : gapRows.slice(0, 30)
  const shorTop = model.shorPrimitives.slice(0, 2).map(a => `${a.name} (${a.projects})`).join(' · ') || '—'
  const nextLibs = model.spRows.slice(1, 3).map(sp => `${libName(sp.lib).split('/').pop()} (${sp.n})`).join(' · ') || '—'
  const mathTop = ['bn254-pairing', 'poseidon', 'kzg'].map(id => {
    const algo = idx.algoById.get(id)
    const count = model.mathUse.get(id) ?? (algo?.ai_math_status ? 0 : '—')
    return `${algo?.name.replace('-PAIRING', '') ?? id} (${count})`
  }).join(' · ')

  const cuts = idx.summary.grading?.cuts ?? meth?.scoring?.grade_cuts
  const anchors = idx.summary.grading?.anchors ?? meth?.scoring?.grade_anchors
  const boundaries = cuts && [0, cuts.A, cuts.B, cuts.C, cuts.D, 100]
  const groups = view === 'type'
    ? model.grouped.map(g => ({ ...g, wide: g.items.length >= 45 }))
    : (['E', 'D', 'C', 'B', 'A', '?'] as const).map(cat => {
        const grade = cat === '?' ? null : cat
        const index = grade ? GRADES.indexOf(grade) : -1
        const range = grade && boundaries
          ? `${boundaries[index]} ≤ R ${grade === 'E' ? '≤' : '<'} ${boundaries[index + 1]} · `
          : ''
        return {
          cat, grade, wide: cat !== 'A' && cat !== '?',
          items: model.enriched.filter(e => e.grade === grade),
          definition: grade ? range + t(`ref.${grade}`) : t('bd.pendingReason'),
        }
      })
  const quickList = QUICK_BENCHMARKS.filter((id) => idx.projectById.has(id))
  const rulerPins = RULER_SAMPLES
    .map((id) => model.byId.get(id))
    .filter((x): x is typeof activeEntry => !!x && x.s != null && x.s.status === 'scored')
    .sort((a, b) => (a.s!.r - b.s!.r))

  const postureTags = derivePostureTags(activeEntry, activeDetail)
  const factors = activeScore?.factors?.filter(f => f.dim !== 'C').slice(0, 5) ?? []

  return (
    <div className="board-page" data-testid="risk-board">
      {/* ==================== LAYER 1: COMPACT COCKPIT HEADER & PROVENANCE BAR ==================== */}
      <header className="bd-top">
        {dropped.length > 0 && <Notice>{t('filter.ignored', { list: droppedText(dropped, ', ') })}</Notice>}
        <div className="bd-title-row">
          <div className="bd-title-left">
            <h1>{t('bd.title')}</h1>
            <span className="bd-pill ok">
              {t('bd.snapshot', { n: snapDate, m: version })}
            </span>
          </div>
          <div className="bd-top-actions">
            <a className="bd-mini-link" href={href(lang, 'applications')}>
              {t('bd.aave')} <span className="arrow">→</span>
            </a>
            <a className="bd-mini-link" href={href(lang, 'atlas')}>
              {t('bd.atlas')} <span className="arrow">→</span>
            </a>
            <a className="bd-mini-link" href={href(lang, 'method')}>
              {t('bd.method')} <span className="arrow">→</span>
            </a>
          </div>
        </div>

        <div className="bd-heartbeat">
          <span className="bd-pulse" aria-hidden="true" />
          <span>
            <strong>{t('bd.evidence')}</strong>
          </span>
          <span className="bd-hb-sep">·</span>
          <span>{t('bd.projects', { n: num(counts.projects), m: idx.categories.length })}</span>
          <span className="bd-hb-sep">·</span>
          <span>{t('bd.repos', { n: num(counts.repos) })}</span>
          <span className="bd-hb-sep">·</span>
          <span>{t('bd.source', { n: num(counts.code_findings), confirmed: num(counts.confirmed_code_findings), m: precisionPct })}</span>
          <span className="bd-hb-sep">·</span>
          <span>{t('bd.targets', { n: num(counts.onchain_targets) })}</span>
        </div>
      </header>

      {/* ==================== LAYER 2: 4 ANSWER-FIRST EXECUTIVE KPI CARDS ==================== */}
      <section className="bd-kpis" aria-label={t('bd.kpis')}>
        {/* KPI 1: Overall Grade Health */}
        <article className="bd-kpi">
          <div className="bd-kpi-head">
            <span className="bd-kpi-label">{t('bd.grades')}</span>
            <span className="bd-pill">{t('bd.graded', { n: num(model.scoredCount), m: num(model.ungradedCount) })}</span>
          </div>
          <div className="bd-kpi-main">
            <span className="bd-kpi-val val-warn">{model.highRiskPct}% {t('bd.high')}</span>
            <span className="bd-kpi-extra">{num(model.highRiskCount)}/{num(model.scoredCount)}</span>
          </div>
          <div className="bd-kpi-sub">
            {t('bd.lowSummary', { a: num(model.gradeCounts.A), b: num(model.gradeCounts.B) })}
          </div>
          <div className="bd-kpi-bar" title={GRADES.map((g) => `${g}: ${model.gradeCounts[g]}`).join(' · ')}>
            {GRADES.map((g) => (
              <span key={g} style={{ flexGrow: model.gradeCounts[g], background: `var(--grade-${g})` }} />
            ))}
          </div>
          <p className="bd-kpi-explain">
            {t('bd.gradeIntro')}
          </p>
          <div className="bd-kpi-foot">
            <span className="faint mono">A:{model.gradeCounts.A} B:{model.gradeCounts.B} C:{model.gradeCounts.C} D:{model.gradeCounts.D} E:{model.gradeCounts.E}</span>
            <a href={href(lang, 'scores')}>{t('bd.scores')}</a>
          </div>
        </article>

        {/* KPI 2: Quantum Exposure & PQC Readiness */}
        <article className="bd-kpi">
          <div className="bd-kpi-head">
            <span className="bd-kpi-label">{t('bd.quantum')}</span>
            <span className="bd-pill warn">{t('bd.exposed', { n: num(model.shorExposed.length), m: num(counts.projects) })}</span>
          </div>
          <div className="bd-kpi-main">
            <span className="bd-kpi-val">{num(model.shorNoPq.length)} {t('bd.noPq')}</span>
            <span className="bd-kpi-extra">
              {t('bd.hasPq', { n: num(model.withPq.length) })}
            </span>
          </div>
          <div className="bd-kpi-sub" title={shorTop}>{shorTop}</div>
          <div className="bd-kpi-bar">
            <span style={{ flexGrow: model.shorNoPq.length, background: 'var(--q-shor)' }} />
            <span style={{ flexGrow: model.withPq.length, background: 'var(--q-grover)' }} />
            <span style={{ flexGrow: counts.projects - model.shorNoPq.length - model.withPq.length, background: 'var(--q-safe)' }} />
          </div>
          <p className="bd-kpi-explain">
            {t('bd.shorIntro')}
          </p>
          <div className="bd-kpi-foot">
            <span className="faint">{t('bd.fips')}</span>
            <a href={href(lang, 'quantum')}>{t('bd.migration')}</a>
          </div>
        </article>

        {/* KPI 3: Supply-Chain Single-Point Bottleneck */}
        <article className="bd-kpi kpi-warn">
          <div className="bd-kpi-head">
            <span className="bd-kpi-label">{t('bd.bottleneck')}</span>
            <span className="bd-pill info">SPOF · {num(model.spLensCount)} {t('bd.libs')}</span>
          </div>
          <div className="bd-kpi-main">
            <span className="bd-kpi-val">
              {model.topSp ? libName(model.topSp.lib).split('/').pop() : '—'} · {model.topSp?.n ?? 0}{t('bd.users')}
            </span>
          </div>
          <div className="bd-kpi-sub" title={nextLibs}>{nextLibs}</div>
          <ShareBar count={model.topSp?.n ?? 0} total={counts.projects} color="var(--ev-dep)" />
          <p className="bd-kpi-explain">{t('bd.libIntro')}</p>
          <div className="bd-kpi-foot">
            <span className="faint">{t('bd.shared')}</span>
            <a href={href(lang, 'single-points')}>{t('bd.allLibs')}</a>
          </div>
        </article>

        {/* KPI 4: Alert-bordered Math Fragility & Claim-vs-Code Gap */}
        <article className="bd-kpi kpi-alert">
          <div className="bd-kpi-head">
            <span className="bd-kpi-label">{t('bd.warning')}</span>
            <span className="bd-pill alert">{t('bd.alert')}</span>
          </div>
          <div className="bd-kpi-main">
            <span className="bd-kpi-val val-danger">
              {num(model.withSensitive.length)} {t('bd.params')}
            </span>
            <span className="bd-kpi-extra">{t('bd.diff', { n: num(model.gapLensCount) })}</span>
          </div>
          <div className="bd-kpi-sub" title={mathTop}>{mathTop}</div>
          <ShareBar count={model.withSensitive.length} total={counts.projects} color="var(--grade-E)" />
          <p className="bd-kpi-explain">{t('bd.mathIntro')}</p>
          <div className="bd-kpi-foot">
            <span className="faint">{t('bd.sdkCount', { n: num(model.sdkCount) })}</span>
            <a href={href(lang, 'ai-math')}>{t('bd.math')}</a>
          </div>
        </article>
      </section>

      {/* ==================== LAYER 3: ECOSYSTEM RISK TREEMAP + LIVE DIAGNOSTIC COCKPIT ==================== */}
      <section className="bd-sec" ref={mapRef} aria-labelledby="bd-map-heading">
        <div className="bd-sec-head">
          <div className="bd-sec-title">
            <h2 id="bd-map-heading">{t('bd.mapTitle')}</h2>
            <span className="bd-pill ok">{t('bd.matched', { n: num(matches.size), m: num(counts.projects) })}</span>
          </div>
          <div className="bd-grade-legend">
            {GRADES.map((g) => (
              <span key={g} className="bd-gl-item" title={t(`ref.${g}`)}>
                <span className="bd-gl-swatch" style={{ background: `var(--grade-${g})` }} />
                <span>{g}</span>
              </span>
            ))}
            <span className="bd-gl-item">
              <span className="bd-gl-swatch" style={{ background: 'var(--grade-none)' }} />
              <span>{t('bd.ungraded')}</span>
            </span>
            <span className="bd-gl-item">
              <span className="bd-gl-swatch sdk" />
              <span>{t('bd.dashed')}</span>
            </span>
          </div>
        </div>
        <div className="bd-toolbar">
          <div className="bd-filters" role="group" aria-label={t('bd.filters')}>
            {filters.map(fid => (
              <button
                key={fid}
                type="button"
                className={`bd-fbtn${filter === fid ? ' on' : ''}`}
                aria-pressed={filter === fid}
                onClick={() => update({ filter: fid })}
              >
                <span>{t(`bd.filter.${fid}`)}</span>
                <span className="num">{model.enriched.filter(e => matchesBoardFilter(e, fid, search, entity)).length}</span>
              </button>
            ))}
            <input type="search" aria-label={t('bd.search')} placeholder={t('bd.search')} value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <div className="bd-tab-strip">
            {views.map(v => <button key={v} className={`bd-tab${view === v ? ' on' : ''}`} aria-pressed={view === v}
              onClick={() => update({ view: v })}>{t(`bd.view.${v}`)}</button>)}
          </div>
          {entity && <button className="bd-fbtn bd-active" onClick={() => setEntity(null)}>
            {t('bd.active', { name: entity.id, n: entity.projects.size })} ×
          </button>}
        </div>

        <div className="bd-cockpit-grid">
          {/* Left: Dense Categorized Tile Map */}
          <div className="bd-treemap">
            {groups.map((g) => (
              <div key={g.cat} className={`bd-cat-box${g.wide ? ' span-2' : ''}`}>
                <div className="bd-cat-head">
                  {'grade' in g ? (
                    <>
                      <strong className="bd-cat-name">
                        <GradeBadge grade={g.grade} size="sm" />
                        {g.grade ? t('grade.aria', { g: g.grade }) : t('grade.none')} ({g.items.length})
                      </strong>
                      <span className="bd-cat-meta">{g.definition}</span>
                    </>
                  ) : (
                    <>
                      <a className="bd-cat-name" href={href(lang, 'type', g.cat)}>
                        <span className="dotc" style={{ ['--c' as string]: pal.category(g.cat) }} />
                        <span>{category(g.cat)}</span>
                        <span className="faint mono">({g.items.length})</span>
                      </a>
                      <span className="bd-cat-meta">
                        {g.median != null && cuts
                          ? t('bd.median', { n: g.median.toFixed(1), m: gradeOfR(g.median, cuts) })
                          : t('bd.noMedian')}
                      </span>
                    </>
                  )}
                </div>
                <div className="bd-tiles">
                  {g.items.map((e) => {
                    const hit = matches.has(e)
                    const isSel = activeEntry.p.id === e.p.id
                    const gKey = e.grade ?? 'none'
                    return (
                      <button
                        key={e.p.id}
                        type="button"
                        className={`bd-tile${e.s?.scope === 'sdk_only' ? ' sdk' : ''}${isSel ? ' active' : ''}${!hit ? ' dim' : ''}`}
                        style={{ ['--tc' as string]: `var(--grade-${gKey})` }}
                        onClick={() => selectProject(e.p.id, 'tile')}
                        aria-pressed={isSel}
                        title={`${e.p.name} · ${category(e.p.category)} · ${e.grade ? `${t('bd.grade')} ${e.grade} (R=${e.s?.r.toFixed(1)})` : t('grade.none')}`}
                      >
                        <span className="bd-tile-g">{e.grade ?? '?'}</span>
                        <span className="bd-tile-n">{e.p.name}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Right: Sticky Live Project Diagnostic Inspector */}
          <aside className="bd-inspector" ref={inspectorRef} aria-live="polite" data-testid="board-inspector">
            <div className="bd-insp-quick">
              <span>{t('bd.samples')}</span>
              {quickList.map((qid) => (
                <button
                  key={qid}
                  type="button"
                  className={`bd-qchip${activeEntry.p.id === qid ? ' on' : ''}`}
                  onClick={() => selectProject(qid, 'quick')}
                >
                  {idx.projectById.get(qid)?.name ?? qid}
                </button>
              ))}
            </div>

            <div className="bd-insp-body">
              <div className="bd-insp-head">
                <div className="bd-insp-title">
                  <GradeBadge grade={activeEntry.grade} scope={activeEntry.s?.scope} size="md" />
                  <div>
                    <h3>{activeEntry.p.name}</h3>
                    <div className="bd-insp-meta">
                      {category(activeEntry.p.category)} · {num(activeEntry.p.repos)} {t('bd.repoUnit')}
                      {activeScore ? ` · ${t('rc.confidence')}: ${t(`conf.${activeScore.confidence}`)}` : ''}
                    </div>
                  </div>
                </div>
                <a className="btn sm primary" href={href(lang, 'project', activeEntry.p.id)}>
                  {t('bd.report')} <span className="arrow">→</span>
                </a>
              </div>

              {/* Human-readable posture capsules */}
              <div className="bd-posture-tags">
                {postureTags.map((tg) => (
                  <span key={tg.key} className={`bd-ptag ${tg.tone}`}>
                    {t(tg.key, { value: tg.value ?? '' })}
                    {mode === 'expert' && tg.score != null && ` · S=${tg.score.toFixed(1)}`}
                  </span>
                ))}
              </div>

              {/* 5-Dimension Compact Bars */}
              {activeEntry.s && activeEntry.s.status !== 'unscored' && (
                <div className="bd-dims">
                  {([
                    ['r', t('bd.risk'), activeEntry.s.r, `var(--grade-${activeEntry.grade ?? 'none'})`],
                    ['q', t('bd.q'), activeEntry.s.q, 'var(--q-shor)'],
                    ['s', t('bd.s'), activeEntry.s.s, 'var(--ev-dep)'],
                    ['f', t('bd.f'), activeEntry.s.f, 'var(--grade-E)'],
                    ['c', t('bd.c'), activeEntry.s.c, 'var(--q-safe)'],
                  ] as const).map(([key, lbl, val, col]) => (
                    <div key={key} className="bd-dim-row">
                      <span className="bd-dim-lbl">{lbl}{mode === 'expert' && ` ${key.toUpperCase()}`}</span>
                      <div className="bd-dim-bar">
                        <div className="bd-dim-fill" style={{ width: `${Math.min(100, Math.max(0, val))}%`, background: col }} />
                      </div>
                      <span className="num">{val.toFixed(1)}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* 4 Plain-Language Core Explanations */}
              {detail?.id !== activeEntry.p.id ? (
                <p className="faint small mono">{t('common.loading')}…</p>
              ) : activeScore ? (
                <div className="bd-qa">
                  {([
                    ['grade', t('bd.verdict')],
                    ['stuck', t('bd.stuck')],
                    ['fragile', t('bd.fragile')],
                    ['certainty', t('bd.certainty')],
                  ] as const).map(([sec, heading]) => {
                    const lines = activeScore.explanations?.[lang]?.[sec]
                    if (!lines?.length) return null
                    return (
                      <div key={sec} className="bd-qa-item">
                        <span className="bd-qa-k">{heading}</span>
                        <p className="bd-qa-v">
                          {lines.map((line, idxLine) => (
                            <span key={idxLine}>{idxLine > 0 ? ' ' : ''}<Markup text={line} /></span>
                          ))}
                        </p>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <p className="muted small">{keySentence(activeEntry.s, t, mode === 'plain')}</p>
              )}
              {mode === 'expert' && factors.length > 0 && (
                <div className="table-scroll">
                  <table className="bd-compact-table">
                    <thead><tr><th>Q/S/F</th><th>{t('bd.event')}</th><th>{t('bd.prob')}</th><th>+ΔR</th></tr></thead>
                    <tbody>{factors.map(f => <tr key={`${f.dim}-${f.rank}`}>
                      <td>{f.dim}</td><td>{eventName(f, idx, t)}</td>
                      <td>{pct(f.p)}</td><td>+{f.delta.toFixed(2)}</td>
                    </tr>)}</tbody>
                  </table>
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* Q-Day style progressive disclosure drawer */}
        <details className="bd-note">
          <summary>{t('bd.help')}</summary>
          <div className="bd-note-body">
            <ul>
              <li>
                <strong>{t('bd.whyB')}</strong>{' '}
                {t('bd.whyBText')}
              </li>
              <li>
                <strong>{t('bd.scope')}</strong>{' '}
                {t('bd.scopeText')}
              </li>
              <li>
                <strong>{t('bd.unknown')}</strong>{' '}
                {t('bd.unknownText', { n: num(model.ungradedCount) })}
              </li>
            </ul>
          </div>
        </details>
      </section>

      {/* ==================== LAYER 4: 0-100 RISK REFERENCE RULER & INSTITUTION BREAKDOWN ==================== */}
      <section className="bd-sec" aria-labelledby="bd-ruler-heading">
        <div className="bd-sec-head">
          <div className="bd-sec-title">
            <h2 id="bd-ruler-heading">{t('bd.scale')}</h2>
            <span className="bd-pill">{t('bd.standard')}</span>
          </div>
          <a className="bd-mini-link" href={href(lang, 'directory')}>
            {t('bd.heatmap')} <span className="arrow">→</span>
          </a>
        </div>
        <p className="bd-sec-sub">
          {t('bd.ruler')}
        </p>

        {boundaries && anchors && <div className="bd-ruler-box">
          <div>
            <div className="bd-ruler-track" role="img" aria-label={t('bd.bands')}>
              {GRADES.map((g, i) => {
                const start = boundaries[i]
                const end = boundaries[i + 1]
                return <div key={g} className="bd-ruler-zone" style={{ width: `${end - start}%`, background: `var(--grade-${g})` }}>
                  {g}<span>{start}–{end}</span>
                </div>
              })}
            </div>
            <div className="bd-ruler-pins">
              {rulerPins.map((e, i) => (
                <button
                  key={e.p.id}
                  type="button"
                  className="bd-pin"
                  style={{ left: `${Math.min(96, Math.max(4, e.s!.r))}%` }}
                  onClick={() => selectProject(e.p.id)}
                  title={`${e.p.name}: R = ${e.s!.r.toFixed(1)} (${e.grade})`}
                >
                  <span className="bd-pin-stem" style={{ height: 8 + (i % 4) * 23 }} />
                  <span className="bd-pin-tag">{e.p.name} · {e.s!.r.toFixed(0)}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="bd-anchors-grid">
            {GRADES.map((g) => (
              <div key={g} className="bd-anchor-card">
                <div className="bd-anchor-head">
                  <span><GradeBadge grade={g} size="sm" /> {t('bd.anchor')}</span>
                  <span>R = {anchors[g]}</span>
                </div>
                <div>{t(`ref.${g}`)}</div>
              </div>
            ))}
          </div>
        </div>}

        <Panel flush className="types-panel">
          <div className="table-scroll">
            <table className="bd-compact-table">
              <thead>
                <tr>
                  <th>{t('bd.col.type')}</th>
                  <th className="r">{t('bd.count')}</th>
                  <th>{t('bd.distribution')}</th>
                  <th className="r">{t('bd.medianRisk')}</th>
                  <th className="r">{t('bd.exposedRate')}</th>
                  <th>{t('bd.takeaway')}</th>
                </tr>
              </thead>
              <tbody>
                {model.types.map((r) => {
                  const highShare = GRADES.reduce((s, k) => s + (r.grades[k] ?? 0), 0)
                  const de = (r.grades.D ?? 0) + (r.grades.E ?? 0)
                  const dePct = highShare ? Math.round((100 * de) / highShare) : 0
                  return (
                    <tr key={r.cat} onClick={() => navigate(href(lang, 'type', r.cat))} style={{ cursor: 'pointer' }}>
                      <td>
                        <a className="cell-strong" href={href(lang, 'type', r.cat)} onClick={e => e.stopPropagation()}>
                          <span className="dotc" style={{ ['--c' as string]: pal.category(r.cat) }} />
                          {category(r.cat)}
                        </a>
                      </td>
                      <td className="r num">{num(r.n)}</td>
                      <td><GradeStrip counts={r.grades} size="sm" /></td>
                      <td className="r">
                        <MiniBar
                          value={r.median}
                          max={100}
                          color={r.median == null || !cuts ? 'var(--grade-none)' : `var(--grade-${gradeOfR(r.median, cuts)})`}
                          format={(v) => v.toFixed(1)}
                          width={40}
                        />
                      </td>
                      <td className="r">
                        <MiniBar value={100 * r.exposedNoPq} max={100} color="var(--q-shor)" format={(v) => `${Math.round(v)}%`} width={44} />
                      </td>
                      <td className="muted small">
                        {t('bd.share', { n: highShare ? dePct : '—' })} · {t(`type.${r.cat}.short`)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Panel>

        <details className="bd-note">
          <summary>{t('bd.whyUnion')}</summary>
          <div className="bd-note-body">
            <p>
              {t('bd.union')}
            </p>
          </div>
        </details>
      </section>

      {/* ==================== LAYER 5: SUPPLY-CHAIN SPOFS vs QUANTUM / AI-MATH THREATS ==================== */}
      <section className="bd-sec" aria-labelledby="bd-threats-heading">
        <div className="bd-sec-head">
          <div className="bd-sec-title">
            <h2 id="bd-threats-heading">{t('bd.threats')}</h2>
          </div>
        </div>

        <div className="bd-dual">
          {/* Left Panel: Top 10 Single-Point Libraries */}
          <Panel
            title={t('bd.topLibs')}
            count={t('bd.totalLibs', { n: num(model.spLensCount) })}
            actions={<a className="bd-mini-link" href={href(lang, 'single-points')}>{t('bd.all')}</a>}
            flush
          >
            <div className="table-scroll">
              <table className="bd-compact-table">
                <thead>
                  <tr>
                    <th>{t('bd.library')}</th>
                    <th className="r">{t('bd.sole')}</th>
                    <th>{t('bd.examples')}</th>
                    <th>{t('bd.map')}</th>
                  </tr>
                </thead>
                <tbody>
                  {model.spRows.slice(0, 10).map((sp) => (
                    <tr key={sp.lib}>
                      <td>
                        <a className="cell-strong mono" href={href(lang, 'library', sp.lib)} title={libName(sp.lib)}>
                          {libName(sp.lib).replace(/^github\.com\//, '')}
                        </a>
                        {mode === 'expert' && <div className="faint mono small">{sp.lib}</div>}
                      </td>
                      <td className="r">
                        <MiniBar value={sp.n} max={model.spRows[0]?.n ?? 0} color="var(--ev-dep)" width={42} />
                        <GradeStrip counts={sp.grades} size="sm" />
                      </td>
                      <td>
                        <div className="bd-proj-inline">
                          {sp.projects.slice(0, 3).map((pid) => (
                            <button
                              key={pid}
                              type="button"
                              className="bd-pmini"
                              onClick={() => selectProject(pid)}
                            >
                              {idx.projectById.get(pid)?.name ?? pid}
                            </button>
                          ))}
                          {sp.projects.length > 3 && <span className="faint small">+{sp.projects.length - 3}</span>}
                        </div>
                      </td>
                      <td>{highlight('lib', libName(sp.lib), sp.projects)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {/* Right Panel: Switchable AI/Math Watch | Shor Migration | PQC Pioneers */}
          <Panel
            title={
              threatTab === 'math'
                ? (t('bd.mathTitle'))
                : threatTab === 'shor'
                  ? (t('bd.shorTitle'))
                  : (t('bd.pqTitle', { n: num(model.withPq.length) }))
            }
            actions={
              <div className="bd-tab-strip" role="tablist">
                <button type="button" role="tab" aria-selected={threatTab === 'math'} className={`bd-tab${threatTab === 'math' ? ' on' : ''}`} onClick={() => update({ tab: 'math' })}>
                  {t('bd.tabMath')}
                </button>
                <button type="button" role="tab" aria-selected={threatTab === 'shor'} className={`bd-tab${threatTab === 'shor' ? ' on' : ''}`} onClick={() => update({ tab: 'shor' })}>
                  {t('bd.tabShor')}
                </button>
                <button type="button" role="tab" aria-selected={threatTab === 'pqc'} className={`bd-tab${threatTab === 'pqc' ? ' on' : ''}`} onClick={() => update({ tab: 'pqc' })}>
                  {t('bd.tabPq', { n: model.withPq.length })}
                </button>
              </div>
            }
            flush
          >
            {threatTab === 'math' && (
              <div className="table-scroll">
                <table className="bd-compact-table">
                  <thead>
                    <tr>
                      <th>{t('bd.primitive')}</th>
                      <th>{t('bd.vector')}</th>
                      <th className="r">{t('bd.production')}</th>
                      <th>{t('bd.map')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {model.mathPrimitives.map((a) => {
                      const sens = a.ai_math_status === 'parameter_sensitive'
                      const cnt = model.mathUse.get(a.id) ?? 0
                      return (
                        <tr key={a.id}>
                          <td><a className="cell-strong" href={href(lang, 'primitive', a.id)}>{a.name}</a></td>
                          <td>
                            <span className={`bd-pill ${sens ? 'alert' : 'warn'}`}>
                              {t(`ai.${a.ai_math_status ?? 'exploratory_watch'}`)}
                            </span>{' '}
                            <span className="faint small">{(a.risk ?? []).map((rk) => t(`risk.${rk}`)).join(' · ')}</span>
                          </td>
                          <td className="r">
                            <MiniBar value={cnt} max={model.mathUse.get(model.mathPrimitives[0]?.id ?? '') ?? 1} color={sens ? 'var(--grade-E)' : 'var(--q-grover)'} width={44} />
                          </td>
                          <td>{highlight('algo', a.name, model.enriched
                            .filter(e => e.sensitive.includes(a) || e.watch.includes(a)).map(e => e.p.id))}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {threatTab === 'shor' && (
              <div className="table-scroll">
                <table className="bd-compact-table">
                  <thead>
                    <tr>
                      <th>{t('bd.target')}</th>
                      <th>{t('bd.path')}</th>
                      <th className="r">{t('bd.dependencies')}</th>
                      <th>{t('bd.map')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {model.shorPrimitives.map((a) => (
                      <tr key={a.id}>
                        <td><a className="cell-strong" href={href(lang, 'primitive', a.id)}>{a.name}</a></td>
                        <td className="muted small">
                          {t(replacementLabelKey(a))} ·{' '}
                          {t(`bd.path.${replacementKind(a)}`)}
                        </td>
                        <td className="r">
                          <MiniBar value={a.projects} max={model.shorPrimitives[0]?.projects ?? 1} color="var(--q-shor)" width={44} />
                        </td>
                        <td>{highlight('algo', a.name, model.enriched.filter(e => e.shor.includes(a.id)).map(e => e.p.id))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {threatTab === 'pqc' && (
              <div className="bd-pq-grid">
                <p className="muted small" style={{ margin: 0 }}>
                  {t('bd.pqNote')}
                </p>
                <div className="bd-pq-cards">
                  {model.withPq.map((e) => (
                    <button
                      key={e.p.id}
                      type="button"
                      className="bd-pq-chip"
                      onClick={() => selectProject(e.p.id)}
                    >
                      <span className="cell-strong">{e.p.name}</span>
                      <span className="bd-pq-algos">{e.pq.join(' · ')}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Panel>
        </div>
      </section>

      {/* ==================== LAYER 6: 5-LAYER EVIDENCE FUNNEL & ANTI-FALSE-POSITIVE GUARDRAILS ==================== */}
      <section className="bd-sec" aria-labelledby="bd-funnel-heading">
        <div className="bd-sec-head">
          <div className="bd-sec-title">
            <h2 id="bd-funnel-heading">{t('bd.funnel')}</h2>
            <span className="bd-pill info">{t('bd.gapCount', { n: num(model.gapLensCount) })}</span>
          </div>
          <a className="bd-mini-link" href={href(lang, 'lens', 'claim_vs_code_gap')}>
            {t('bd.lens')} <span className="arrow">→</span>
          </a>
        </div>

        <div className="bd-funnel">
          <div className="bd-fstep">
            <div className="bd-fstep-top">
              <span className="bd-fstep-lvl" style={{ color: 'var(--ev-claim)' }}>L0 · {t('bd.claims')}</span>
              <span className="bd-fstep-num">{num(counts.claims)}</span>
            </div>
            <h3>{t('bd.docs')}</h3>
            <p>{t('bd.docsText')}</p>
          </div>

          <div className="bd-fstep">
            <div className="bd-fstep-top">
              <span className="bd-fstep-lvl" style={{ color: 'var(--ev-dep)' }}>L1/L2 · {t('bd.prod')}</span>
              <span className="bd-fstep-num">{num(counts.dependencies)}</span>
            </div>
            <h3>{t('bd.locks')}</h3>
            <p>{t('bd.locksText', { n: num(counts.libraries) })}</p>
          </div>

          <div className="bd-fstep">
            <div className="bd-fstep-top">
              <span className="bd-fstep-lvl" style={{ color: 'var(--ev-source)' }}>L3 · {t('bd.confirmed')}</span>
              <span className="bd-fstep-num">{num(counts.confirmed_code_findings)}</span>
            </div>
            <h3>{t('bd.ast')}</h3>
            <p>{t('bd.astText', { n: num(counts.code_scanned_projects), m: precisionPct })}{mode === 'expert' && t('bd.recall', { value: pct(bench?.recall) })}</p>
          </div>

          <div className="bd-fstep">
            <div className="bd-fstep-top">
              <span className="bd-fstep-lvl" style={{ color: 'var(--accent)' }}>L4 · {t('bd.graph')}</span>
              <span className="bd-fstep-num">{t('bd.graphLanguages')}</span>
            </div>
            <h3>{t('bd.prune')}</h3>
            <p>{t('bd.pruneText')}</p>
          </div>

          <div className="bd-fstep">
            <div className="bd-fstep-top">
              <span className="bd-fstep-lvl" style={{ color: 'var(--ev-onchain)' }}>On-Chain · {t('bd.bytecode')}</span>
              <span className="bd-fstep-num">{num(counts.onchain_findings)}</span>
            </div>
            <h3>{t('bd.contract')}</h3>
            <p>{t('bd.contractText', { n: num(counts.onchain_targets) })}</p>
          </div>
        </div>
        <details className="bd-note">
          <summary>{t('bd.gaps', { n: model.gapLensCount })}</summary>
          <div className="bd-note-body">
            <div className="bd-filters">
              <input type="search" value={gapSearch} aria-label={t('bd.findGap')} placeholder={t('bd.findGap')}
                onChange={e => setGapSearch(e.target.value)} />
              {!gapQuery && gapRows.length > 30 && <button className="bd-pmini" onClick={() => setShowAll(!showAll)}>
                {t(showAll ? 'bd.less' : 'bd.more')}
              </button>}
              {highlight('gap', t('bd.gap'), model.gaps.map(([id]) => id))}
              <span>{t('bd.showing', { shown: visibleGaps.length, n: gapRows.length })}</span>
            </div>
            <div className="table-scroll">
              <table className="bd-compact-table">
                <thead><tr>{['project', 'type', 'grade', 'reason', 'report'].map(k => <th key={k}>{t(`bd.col.${k}`)}</th>)}</tr></thead>
                <tbody>{visibleGaps.map(({ id, entry, reason }) => (
                  <tr key={id}>
                    <td><button className="bd-pmini" onClick={() => selectProject(id)}>{entry?.p.name ?? id}</button></td>
                    <td>{entry ? category(entry.p.category) : '—'}</td>
                    <td><GradeBadge grade={entry?.grade ?? null} size="sm" /></td>
                    <td>{reason}</td>
                    <td><a href={href(lang, 'project', id)}>{t('bd.report')} →</a></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </div>
        </details>
      </section>
    </div>
  )
}
