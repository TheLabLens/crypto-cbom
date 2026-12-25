// Report-card building blocks shared by the project page and the guide (design §5.3).
import { useCallback, useMemo, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { componentEvidence, EV, topEvidence, GRADES, libName, type Factor, type Grade, type Grading, type Indexed, type ProjectDetail, type ProjectScore, type Scope, type ScoreView, type Section } from '../data'
import { useT } from '../i18n'
import { href, navigate } from '../router'
import { keySentence as keySentenceKey } from '../lib/keySentence'
import { useStore } from '../store'
import type { Palette } from '../theme'
import { Chart } from './Chart'
import { Markup } from './Term'
import { Panel } from './Panel'
import { qColor } from './ui'

type T = ReturnType<typeof useT>['t']

/** One plain sentence per project from its summary score: the dimension that drives its risk, or why it has no grade. */
export function keySentence(s: ScoreView | undefined, t: T, plain = false) {
  const k = keySentenceKey(s, plain)
  return t(k.key, k.vars)
}

/** Grade letter on its colour, or "?" when there is no grade; the scope note is written out, not only coloured. */
export function GradeBadge({ grade, scope, size = 'md' }: { grade: Grade | null; scope?: Scope; size?: 'sm' | 'md' | 'lg' }) {
  const { t } = useT()
  const letter = grade ?? '?'
  const sdk = scope === 'sdk_only'
  return (
    <span className={`grade-badge ${size}`} style={{ ['--g' as string]: `var(--grade-${grade ?? 'none'})` }}
      aria-label={grade ? t('grade.aria', { g: grade }) + (sdk ? ` (${t('scope.sdk_only')})` : '') : t('grade.none')}>
      <span className="grade-letter" aria-hidden="true">{letter}</span>
      {sdk && size !== 'sm' && <span className="grade-scope" aria-hidden="true">{t('scope.sdk_only')}</span>}
    </span>
  )
}

/** Stacked strip of grade counts with the letters and numbers written on it.
 *  `sm` (table cells): thin, letters only on segments of 15 % or more, counts in the title and label (design §3.3). */
export function GradeStrip({ counts, size = 'md' }: { counts: Partial<Record<Grade, number>>; size?: 'md' | 'sm' }) {
  const { t, num } = useT()
  const total = GRADES.reduce((s, g) => s + (counts[g] ?? 0), 0)
  if (!total) return <span className="faint small">—</span>
  const sm = size === 'sm'
  return (
    <span className={`grade-strip${sm ? ' sm' : ''}`} role="img" aria-label={GRADES.map((g) => `${g} ${counts[g] ?? 0}`).join(', ')}>
      {GRADES.map((g) => counts[g] ? (
        <span key={g} style={{ flexGrow: counts[g], ['--g' as string]: `var(--grade-${g})` }} title={`${t('grade.aria', { g })}: ${num(counts[g]!)}`}>
          {(!sm || counts[g]! / total >= 0.15) && <b>{g}</b>}{!sm && counts[g]! / total > 0.07 && <i>{num(counts[g]!)}</i>}
        </span>
      ) : null)}
    </span>
  )
}

/** 100 % stacked bars: share of each grade among the scored projects of each type, so small types stay visible (§11.1). */
export function GradeByCategory({ idx, height = 340 }: { idx: Indexed; height?: number }) {
  const { t, category } = useT()
  const rows = useMemo(() => idx.categories.map((c) => {
    const n = Object.fromEntries(GRADES.map((g) => [g, 0])) as Record<Grade, number>
    for (const p of idx.summary.projects) {
      const s = idx.scores.get(p.id)
      if (p.category === c && s?.status === 'scored' && s.grade) n[s.grade]++
    }
    return { c, n, total: GRADES.reduce((x, g) => x + n[g], 0) }
  }).filter((r) => r.total > 0), [idx])
  const share = (r: (typeof rows)[number], g: Grade) => Math.round((1000 * r.n[g]) / r.total) / 10
  const option = useCallback((p: Palette) => ({
    grid: { left: 130, right: 24, top: 34, bottom: 24 },
    legend: { top: 0, textStyle: { color: p.text2 }, icon: 'roundRect' },
    tooltip: {
      trigger: 'axis', axisPointer: { type: 'shadow' },
      formatter: (items: { dataIndex: number }[]) => {
        const r = rows[items[0]?.dataIndex ?? 0]
        return r ? `<b>${category(r.c)}</b> · ${r.total}<br/>` + GRADES.map((g) => `${g}: ${r.n[g]} (${share(r, g)}%)`).join('<br/>') : ''
      },
    },
    xAxis: { type: 'value', max: 100, splitNumber: 4, axisLabel: { color: p.text3, formatter: '{value}%' }, splitLine: { lineStyle: { color: p.line } } },
    yAxis: { type: 'category', inverse: true, data: rows.map((r) => `${category(r.c)} · ${r.total}`), axisLabel: { color: p.text2 }, axisLine: { lineStyle: { color: p.lineStrong } } },
    series: GRADES.map((g) => ({
      name: t('grade.aria', { g }), type: 'bar', stack: 'g', barWidth: 16, itemStyle: { color: p.grade[g], borderRadius: 2 },
      label: { show: true, formatter: (x: { value: number }) => (x.value >= 6 ? g : ''), color: p.gradeInk, fontSize: 10, fontWeight: 600 },
      data: rows.map((r) => share(r, g)),
    })),
  }), [rows, t, category])
  const table = { head: [t('tbl.type'), ...GRADES.map((g) => g)], rows: rows.map((r) => [`${category(r.c)} · ${r.total}`, ...GRADES.map((g) => `${r.n[g]} (${share(r, g)}%)`)]) }
  return <Chart option={option} height={height} label={t('sc.byCategory')} table={table} />
}

/** Big grade badge, confidence and the one-sentence meaning of the grade (or why there is no grade). */
export function GradePanel({ score }: { score: ProjectScore | null }) {
  const { t, lang } = useT()
  if (!score) return <div className="grade-panel" data-testid="grade-panel"><GradeBadge grade={null} size="lg" /><p className="muted">{t('status.unscored')}</p></div>
  const sentence = score.status === 'scored' ? score.explanations[lang]?.grade?.[0] : null
  return (
    <div className="grade-panel" data-testid="grade-panel">
      <GradeBadge grade={score.grade} scope={score.scope} size="lg" />
      <div className="grade-text">
        <span className="tag">{t('rc.grade')}</span>
        <p className="grade-sentence">{sentence ? <Markup text={sentence} /> : t(`status.${score.status}`)}</p>
        <span className={`conf conf-${score.confidence}`}>{t('rc.confidence')}: {t(`conf.${score.confidence}`)}</span>
        {score.scope === 'sdk_only' && <span className="faint small">{t('scope.sdk_only.d')}</span>}
      </div>
      <GradeMetrics score={score} />
    </div>
  )
}

/** The five dimension values under the verdict: name then value; letters only in expert mode (design §5.13). */
function GradeMetrics({ score }: { score: ProjectScore }) {
  const { t } = useT()
  const mode = useStore((s) => s.mode)
  const scored = score.status !== 'unscored'
  return (
    <dl className="grade-metrics">
      {(['r', 'q', 's', 'f', 'c'] as const).map((k) => (
        <div key={k} className={`grade-metric dim-${k}`}>
          <dt>{t(`dim.${k}`)}{mode === 'expert' && <span className="dim-key mono">{k.toUpperCase()}</span>}</dt>
          <dd>{scored && Number.isFinite(score[k]) ? <span className="num">{score[k].toFixed(1)}</span> : '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

const SECTIONS: Exclude<Section, 'grade'>[] = ['stuck', 'affected', 'fragile', 'certainty']

/** The four plain-language sections (stuck, affected, fragile, certainty) as report rows: heading left, sentences right. */
export function Explanations({ score, hideEmpty }: { score: ProjectScore | null; hideEmpty?: boolean }) {
  const { t, lang } = useT()
  const text = score?.explanations[lang] ?? {}
  return (
    <Panel flush>
      <dl className="report-rows">
        {SECTIONS.filter((sec) => !hideEmpty || text[sec]?.length).map((sec, i) => (
          <div key={sec} className={`report-row ex-${sec}`}>
            <dt><span className="explain-num mono">{String(i + 1).padStart(2, '0')}</span>{t(`rc.${sec}`)}</dt>
            <dd>
              {text[sec]?.length
                ? <ul>{text[sec]!.map((s, j) => <li key={j}><Markup text={s} /></li>)}</ul>
                : <p className="faint">{t('rc.noSection')}</p>}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}

/** Name of a scoring event in reader terms. */
export function eventName(f: Factor, idx: Indexed, t: T) {
  if (f.dim === 'Q') return t('event.quantum')
  if (f.dim === 'S') return libName(f.lib ?? f.event)
  const at = f.event.indexOf(':')
  const kind = f.event.slice(0, at), rest = f.event.slice(at + 1)
  if (kind === 'cause') return t(`cause.${rest}`)
  return `${t(`event.${kind}`)} · ${idx.algoById.get(rest)?.name ?? rest}`
}

function Bar({ value, color, children }: { value: number; color: string; children?: ReactNode }) {
  return (
    <span className="dim-track">
      <motion.span className="dim-fill" style={{ background: color, transformOrigin: 'left' }}
        initial={{ scaleX: 0 }} animate={{ scaleX: Math.min(1, Math.max(0, value / 100)) }} transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }} />
      {children}
    </span>
  )
}

/** Q, S, F and R as 0–100 risk bars (R with the five reference cases), C separately, then the main events. */
export function Dimensions({ score, grading, idx }: { score: ProjectScore; grading: Grading; idx: Indexed }) {
  const { t, num, lang } = useT()
  const mode = useStore((s) => s.mode)
  const fmt = (v: number) => (Number.isInteger(v) ? num(v) : v.toFixed(1))
  const rows: { k: 'q' | 's' | 'f' | 'r'; v: number; color: string }[] = [
    { k: 'q', v: score.q, color: 'var(--q-shor)' }, { k: 's', v: score.s, color: 'var(--ev-dep)' },
    { k: 'f', v: score.f, color: 'var(--ev-search)' }, { k: 'r', v: score.r, color: `var(--grade-${score.grade ?? 'none'})` },
  ]
  const factors = score.factors.filter((f) => f.dim !== 'C' && (mode === 'expert' || f.delta > 0))
    .sort((a, b) => b.delta - a.delta).slice(0, mode === 'expert' ? undefined : 5)
  return (
    <div className="dims">
      <div className="dim-list">
        {rows.map(({ k, v, color }) => (
          <div key={k} className={`dim-row dim-${k}`}>
            <span className="dim-name">{t(`dim.${k}`)}{mode === 'expert' && <span className="dim-key mono">{k.toUpperCase()}</span>}</span>
            <Bar value={v} color={color}>
              {k === 'r' && GRADES.map((g) => (
                <span key={g} className="dim-anchor" style={{ left: `${grading.anchors[g]}%` }} title={t(`ref.${g}`)}>
                  <span>{g}</span>
                </span>
              ))}
            </Bar>
            <span className="dim-val num">{fmt(v)}</span>
            <span className="dim-desc">
              {t(`dim.${k}.d`)}
              {k === 'q' && <> {t('dim.q_exposure', { x: fmt(score.q_exposure) })} {t('dim.q_surface', { n: num(score.q_surface) })}</>}
            </span>
          </div>
        ))}
        <div className="dim-row dim-c">
          <span className="dim-name">{t('dim.c')}{mode === 'expert' && <span className="dim-key mono">C</span>}</span>
          <Bar value={score.c} color="var(--accent)" />
          <span className="dim-val num">{fmt(score.c)}</span>
          <span className="dim-desc">{t('dim.c.d')}</span>
        </div>
      </div>
      <div className="events">
        <h3 className="sub-h">{t('rc.events')}</h3>
        {factors.length ? (
          <table className="table">
            <thead><tr>
              <th>{t('rc.event')}</th><th>{t('rc.functions')}</th>
              {mode === 'expert' && <th className="r">{t('rc.probability')}</th>}
              <th className="r">{t('rc.contribution')}</th>
            </tr></thead>
            <tbody>{factors.map((f) => (
              <tr key={`${f.dim}${f.event}`}>
                <td>
                  {mode === 'expert' ? <span className="dim-key mono">{f.dim}</span> : <span className="dim-tag">{t(`dim.${f.dim.toLowerCase()}`)}</span>} {f.dim === 'S' && f.lib
                    ? <a className="ent" href={href(lang, 'library', f.lib)}>{eventName(f, idx, t)}</a>
                    : eventName(f, idx, t)}
                  {mode === 'expert' && <div className="mono faint small">{f.code}</div>}
                </td>
                <td className="small muted">{[...new Set(f.functions.map((fn) => `${t(`fn.${fn.class}`)} · ${t(`purpose.${fn.zone}`)}`))].slice(0, 3).join(lang === 'zh' ? '；' : '; ')}</td>
                {mode === 'expert' && <td className="r num">{f.p == null ? '—' : f.p.toFixed(3)}</td>}
                <td className="r num">{f.delta.toFixed(1)}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <p className="faint">{t('rc.noEvents')}</p>}
        <p className="faint small">{t('rc.events.d')}</p>
      </div>
    </div>
  )
}

const QUANTUM = ['vulnerable_shor', 'vulnerable_grover', 'quantum_safe', 'unknown'] as const

/** Rows are repository purposes, columns quantum status: which primitives each part of the project uses (§5.3 item 4). */
export function PurposePrimitives({ d, idx, pills }: { d: ProjectDetail; idx: Indexed; pills?: boolean }) {
  const { t, lang } = useT()
  const rows = useMemo(() => {
    const purposeOf = new Map(d.repos.map((r) => [r.id, r.purpose]))
    const sets = new Map<string, Map<string, number>>()
    const add = (row: string, algos: string[], evidence: number) => {
      const masks = sets.get(row) ?? new Map<string, number>()
      for (const a of algos) masks.set(a, (masks.get(a) ?? 0) | evidence)
      sets.set(row, masks)
    }
    for (const c of d.components) {
      if (c.kind === 'onchain') add('onchain', c.algos, EV.onchain)
      else if (c.kind === 'code' || c.production) {
        for (const r of c.repos) add(purposeOf.get(r) ?? 'other', c.algos, EV[componentEvidence(c)])
      }
    }
    if (d.claims.length) add('protocol', d.claims.map((c) => c.algo_id), EV.claim)
    const order = [...idx.summary.taxonomy.purposes, 'onchain', 'protocol']
    return [...sets].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([purpose, algos]) => {
      const byQ = Object.fromEntries(QUANTUM.map((q) => [q, [] as string[]])) as Record<string, string[]>
      for (const a of algos.keys()) { const al = idx.algoById.get(a); if (al) byQ[al.quantum].push(a) }
      for (const list of Object.values(byQ)) list.sort((x, y) => idx.algoById.get(x)!.name.localeCompare(idx.algoById.get(y)!.name))
      return { purpose, byQ, masks: algos }
    })
  }, [d, idx])
  if (!rows.length) return <p className="faint">{t('rc.noPrimitives')}</p>
  if (pills) return (
    <>
      <p className="report-note">{t('report.legend')}</p>
      <dl className="report-inventory">
        {rows.map(({ purpose, byQ, masks }) => (
          <div key={purpose}>
            <dt>{t(`purpose.${purpose}`)} <span className="num">{masks.size}</span></dt>
            <dd>
              {QUANTUM.flatMap((q) => byQ[q].map((id) => {
                const al = idx.algoById.get(id)!
                const ev = topEvidence(masks.get(id)!)!
                const ai = al.ai_math_status ?? 'unassessed'
                const label = [al.name, t(`ev.${ev}`), `Q · ${t(`q.${q}`)}`, `AI · ${t(`ai.${ai}`)}`].join(' / ')
                return (
                  <a key={id} className="pp-algo" href={href(lang, 'primitive', id)} title={label} aria-label={label}>
                    <i style={{ background: `var(--ev-${ev})` }} />{al.name}
                    <small style={{ ['--quantum' as string]: qColor(q) }}>Q {q === 'vulnerable_shor' ? 'Shor' : q === 'vulnerable_grover' ? 'Grover' : t(`q.${q}`)}</small>
                    <small className={`ai-${ai}`}>AI {ai === 'unassessed' ? '—' : t(`ai.${ai}`)}</small>
                  </a>
                )
              }))}
            </dd>
          </div>
        ))}
      </dl>
    </>
  )
  return (
    <div className="pp-wrap">
      <table className="table pp">
        <thead><tr><th>{t('rc.purpose')}</th>{QUANTUM.map((q) => <th key={q}><span className="qmark" style={{ ['--c' as string]: `var(--q-${q === 'vulnerable_shor' ? 'shor' : q === 'vulnerable_grover' ? 'grover' : q === 'quantum_safe' ? 'safe' : 'unknown'})` }} />{t(`q.${q}`)}</th>)}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.purpose}>
            <td className="cell-strong">{t(`purpose.${r.purpose}`)}</td>
            {QUANTUM.map((q) => (
              <td key={q} className={`pp-cell pp-${q}`}>
                {r.byQ[q].length ? r.byQ[q].map((a) => (
                  <a key={a} className="pp-algo" href={href(lang, 'primitive', a)}>{idx.algoById.get(a)!.name}</a>
                )) : <span className="faint">—</span>}
              </td>
            ))}
          </tr>
        ))}</tbody>
      </table>
    </div>
  )
}

/** Sankey of the single-library events: repository purpose → library → primitive, sized by contribution to R. */
export function SinglePointSankey({ score, idx, responsive }: { score: ProjectScore | null; idx: Indexed; responsive?: boolean }) {
  const { t, lang } = useT()
  const mode = useStore((s) => s.mode)
  const singles = useMemo(() => (score?.factors ?? []).filter((f) => f.dim === 'S' && f.lib && f.delta > 0), [score])
  const flows = useMemo(() => {
    const links = new Map<string, number>()
    const bump = (k: string, v: number) => links.set(k, (links.get(k) ?? 0) + v)
    for (const f of singles) {
      const zones = [...new Set(f.functions.map((fn) => fn.zone))]
      for (const z of zones) bump(`z:${z}|l:${f.lib}`, f.delta / zones.length)
      for (const a of f.algos) bump(`l:${f.lib}|a:${a}`, f.delta / f.algos.length)
    }
    return [...links]
  }, [singles])
  const label = useCallback((id: string) => id.startsWith('z:') ? t(`purpose.${id.slice(2)}`)
    : id.startsWith('l:') ? libName(id.slice(2)) : idx.algoById.get(id.slice(2))?.name ?? id.slice(2), [t, idx])
  const option = useCallback((p: Palette) => {
    const ids = new Set(flows.flatMap(([k]) => k.split('|')))
    const color = (id: string) => id.startsWith('z:') ? p.accent : id.startsWith('l:') ? p.ev.dep : p.q[idx.algoById.get(id.slice(2))?.quantum ?? 'unknown']
    const graph = {
      tooltip: { trigger: 'item', formatter: (x: { dataType: string; data: { source?: string; target?: string; value?: number; name?: string } }) => x.dataType === 'edge'
        ? `${label(x.data.source!)} → ${label(x.data.target!)}<br/>${mode === 'plain' ? t('rc.sankey.tip') : t('rc.contribution')}: <b>${x.data.value!.toFixed(1)}</b>`
        : label(x.data.name!) },
      series: [{
        type: 'sankey', left: 8, right: 240, top: 12, bottom: 12, nodeWidth: 12, nodeGap: 14, draggable: false,
        emphasis: { focus: 'adjacency' }, lineStyle: { color: 'gradient', opacity: p.dark ? 0.35 : 0.42, curveness: 0.5 },
        label: { color: p.text, fontSize: 12, width: 220, overflow: 'break' },
        data: [...ids].map((id) => ({ name: id, itemStyle: { color: color(id), borderWidth: 0 }, label: { formatter: () => label(id) } })),
        links: flows.map(([k, v]) => { const [s, tt] = k.split('|'); return { source: s, target: tt, value: +v.toFixed(2) } }),
      }],
    }
    if (!responsive) return graph
    return {
      ...graph, tooltip: { ...graph.tooltip, confine: true },
      media: [
        { query: { maxWidth: 580 }, option: { series: [{ right: '29%', nodeWidth: 8, label: { width: 72, fontSize: 10, overflow: 'truncate' } }] } },
        { option: { series: [{ right: 190, nodeWidth: 12, label: { width: 176, fontSize: 12, overflow: 'truncate' } }] } },
      ],
    }
  }, [flows, label, idx, mode, t, responsive])
  if (!singles.length) return <p className="notice">{t('rc.noSingle')}</p>
  const table = {
    head: [t('rc.purpose'), t('kind.library'), t('kind.primitive'), t('rc.contribution')], align: ['left', 'left', 'left', 'right'] as ('left' | 'right')[],
    rows: singles.map((f) => [
      [...new Set(f.functions.map((fn) => t(`purpose.${fn.zone}`)))].join(', '),
      <a key="l" className="ent" href={href(lang, 'library', f.lib!)}>{libName(f.lib!)}</a>,
      f.algos.map((a) => idx.algoById.get(a)?.name ?? a).join(', '), f.delta.toFixed(1),
    ]),
  }
  return <Chart option={option} height={Math.max(220, 70 + singles.length * 46)} table={table} label={t('rc.single')}
    onClick={(x) => { const n = (x.data as { name?: string })?.name; if (n?.startsWith('l:')) navigate(href(lang, 'library', n.slice(2))) }} />
}
