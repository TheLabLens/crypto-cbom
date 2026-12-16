import { useCallback, useMemo, useState } from 'react'
import { Chart } from '../components/Chart'
import { DataTable, sortRows, type Column, type SortState } from '../components/DataTable'
import { ExportButton } from '../components/ExportButton'
import { Select } from '../components/kit'
import { GradeBadge } from '../components/report'
import { droppedText, useValidatedQuery } from '../components/useFilters'
import { CountUp, Loading, Notice, PageHead, Section, useAsync } from '../components/ui'
import { EV, GRADES, loadIndexed, type ProjectSummary } from '../data'
import { useT } from '../i18n'
import type { Allowed } from '../lib/filters'
import { PQ_IDS, replacementKeys } from '../lib/pq'
import { QSTATES, quantumShareOption, type QState, type QuantumRow } from '../lib/quantumOption'
import { href, navigate } from '../router'
import type { Palette } from '../theme'

const PROD = EV.claim | EV.dep | EV.path | EV.source | EV.onchain | EV.search
interface Row { p: ProjectSummary; shor: string[]; pq: string[]; state: QState; q: number | null }

export default function QuantumPage() {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, category, num } = useT()
  const allowed = useMemo<Allowed | null>(() => (data ? { type: new Set(data.categories) } : null), [data])
  const { query, dropped, clearDropped } = useValidatedQuery('quantum', '', allowed)
  const type = query.get('type') ?? 'all'
  const [sort, setSort] = useState<SortState>({ key: 'q', desc: true })
  const view = useMemo(() => {
    if (!data) return null
    const rows: Row[] = data.summary.projects.map((p) => {
      const shor: string[] = [], pq: string[] = []
      for (const [i, m] of p.e) {
        if (!(m & PROD)) continue
        const a = data.summary.algorithms[i]
        if (a.quantum === 'vulnerable_shor') shor.push(a.id)
        if (PQ_IDS.has(a.id)) pq.push(a.id)
      }
      const s = data.scores.get(p.id)
      const state: QState = shor.length ? (pq.length ? 'exposed_pq' : 'exposed_nopq') : 'clear'
      return { p, shor, pq, state, q: s && s.status !== 'unscored' ? s.q : null }
    })
    const share: QuantumRow[] = data.categories.map((c) => {
      const counts = Object.fromEntries(QSTATES.map((k) => [k, 0])) as Record<QState, number>
      for (const r of rows) if (r.p.category === c) counts[r.state]++
      return { cat: c, label: category(c), counts }
    })
    return { rows, share }
  }, [data, category])
  const option = useCallback((p: Palette) => quantumShareOption(view?.share ?? [], p, t, type === 'all' ? undefined : type), [view, t, type])
  if (!data || !view) return <Loading error={error} />
  const rows = view.rows.filter((r) => type === 'all' || r.p.category === type)
  const heads = QSTATES.map((k) => rows.filter((r) => r.state === k).length)
  const name = (a: string) => data.algoById.get(a)?.name ?? a
  // Q desc (unscored last), then Shor count desc, then name.
  const defaultOrder = (a: Row, b: Row) => (b.q ?? -1) - (a.q ?? -1) || b.shor.length - a.shor.length || a.p.name.localeCompare(b.p.name)
  const base = [...rows].sort(defaultOrder)
  const score = (r: Row) => data.scores.get(r.p.id)
  const cols: Column<Row>[] = [
    { key: 'name', header: t('tbl.name'), width: 'minmax(150px, 1.4fr)', render: (r) => <span className="cell-strong">{r.p.name}</span>, sort: (r) => r.p.name.toLowerCase() },
    { key: 'cat', header: t('tbl.type'), width: '130px', render: (r) => <span className="muted">{category(r.p.category)}</span>, sort: (r) => r.p.category },
    { key: 'grade', header: t('tbl.grade'), width: '70px', render: (r) => <GradeBadge grade={score(r)?.grade ?? null} scope={score(r)?.scope} size="sm" />,
      sort: (r) => { const s = score(r); return s?.grade ? GRADES.indexOf(s.grade) : 9 } },
    { key: 'q', header: t('dim.q'), width: '70px', align: 'right', render: (r) => <span className="num">{r.q ?? '—'}</span>, sort: (r) => r.q ?? -1 },
    { key: 'n', header: t('q.shorCount'), width: '96px', align: 'right', render: (r) => <span className="num">{r.shor.length}</span>, sort: (r) => r.shor.length },
    { key: 'list', header: t('q.shorNames'), width: 'minmax(180px, 2fr)', render: (r) => <span className="muted small ellipsis" title={r.shor.map(name).join(', ')}>{r.shor.map(name).join(', ') || '—'}</span> },
    { key: 'pq', header: t('q.pqPresent'), width: 'minmax(120px, 1fr)', render: (r) => <span className="small ellipsis">{r.pq.map(name).join(', ') || '—'}</span>, sort: (r) => r.pq.length },
  ]
  const ordered = sort?.key === 'q' && sort.desc ? base : sortRows(base, cols, sort)
  // Most used Shor-breakable primitives within the filter (projects with production evidence), ties by id.
  const use = new Map<string, number>()
  for (const r of rows) for (const a of r.shor) use.set(a, (use.get(a) ?? 0) + 1)
  const targets = [...use].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8)
  const setType = (v: string) => { clearDropped(); navigate(href(lang, 'quantum', '', v === 'all' ? undefined : { type: v }), true) }
  return (
    <div className="page">
      <PageHead kicker={t('nav.risk')} title={t('q.title')} lede={t('q.lede')} />
      {dropped.length > 0 && <Notice>{t('filter.ignored', { list: droppedText(dropped, lang === 'zh' ? '、' : ', ') })}</Notice>}
      <div className="toolbar-row">
        <Select label={t('tbl.type')} value={type} onChange={setType} options={[{ value: 'all', label: t('filter.all') }, ...data.categories.map((c) => ({ value: c, label: category(c) }))]} />
      </div>
      <div className="q-heads" data-testid="q-headline">
        {QSTATES.map((k, i) => (
          <div key={k} className={`q-head q-${k}`}>
            <CountUp value={heads[i]} />
            <span>{t(`qs.${k}.long`)}</span>
            <span className="faint small">{rows.length ? `${Math.round((100 * heads[i]) / rows.length)}%` : '—'}</span>
          </div>
        ))}
      </div>
      <Section title={t('q.byCategory')} lede={t('q.byCategory.d')}>
        <div className="chart-card"><Chart option={option} height={80 + data.categories.length * 30} label={t('q.byCategory')}
          table={{ head: [t('tbl.type'), ...QSTATES.map((k) => t(`qs.${k}`))], rows: view.share.map((r) => [r.label, ...QSTATES.map((k) => num(r.counts[k]))]) }} /></div>
      </Section>
      <Section title={t('q.migration')} lede={t('q.migration.d')}>
        <ol className="migration" data-testid="migration-targets">
          {targets.map(([a, n]) => {
            const al = data.algoById.get(a)!
            return (
              <li key={a}>
                <a className="cell-strong" href={href(lang, 'primitive', a)}>{al.name}</a> <span className="faint small">· {t('q.users', { n: num(n) })}</span>
                <p className="muted small">{replacementKeys(al).map((k) => t(k)).join(' ')}</p>
              </li>
            )
          })}
        </ol>
      </Section>
      <Section title={t('q.ranking')} aside={<ExportButton view="quantum" releaseDate={data.summary.generated_at.slice(0, 10)} count={ordered.length}
        head={['id', 'name', 'type', 'grade', 'q', 'shorCount', 'shor', 'pq'].map((k) => t(`csv.${k}`))}
        rows={() => ordered.map((r) => [r.p.id, r.p.name, category(r.p.category), score(r)?.grade ?? '', r.q, r.shor.length, r.shor.map(name).join('; '), r.pq.map(name).join('; ')])} />}>
        <DataTable testid="quantum-table" rows={ordered} columns={cols} rowKey={(r) => r.p.id} onRow={(r) => navigate(href(lang, 'project', r.p.id))}
          sort={sort} onSort={setSort} minWidth={900} sticky={1} height={Math.min(560, 60 + ordered.length * 46)} />
      </Section>
    </div>
  )
}
