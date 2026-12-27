import { ProjectName } from '../components/ProjectLogo'
import { useCallback, useMemo, useState } from 'react'
import { Chart } from '../components/Chart'
import { DataTable, sortRows, type Column, type SortState } from '../components/DataTable'
import { ExportButton } from '../components/ExportButton'
import { Segmented, Select } from '../components/kit'
import { GradeBadge } from '../components/report'
import { droppedText, useValidatedQuery } from '../components/useFilters'
import { Loading, Notice, PageHead, Section, useAsync } from '../components/ui'
import { Panel } from '../components/Panel'
import { RelatedArticles } from '../components/RelatedArticles'
import { MiniBar, ShareBar } from '../components/viz'
import { GRADES, loadIndexed, type ProjectSummary } from '../data'
import { useT } from '../i18n'
import type { Allowed } from '../lib/filters'
import { replacementKeys, replacementLabelKey } from '../lib/pq'
import { projectQuantum } from '../lib/qstate'
import { QSTATES, quantumShareOption, type QState, type QuantumRow } from '../lib/quantumOption'
import { href, navigate } from '../router'
import type { Palette } from '../theme'

const Q_COLOR = { exposed_nopq: 'var(--q-shor)', exposed_pq: 'var(--q-grover)', clear: 'var(--q-safe)' } as const

interface Row { p: ProjectSummary; shor: string[]; pq: string[]; state: QState; q: number | null; ready: boolean }

export default function QuantumPage() {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, category, num } = useT()
  const allowed = useMemo<Allowed | null>(() => (data ? { type: new Set(data.categories), state: new Set<string>(QSTATES) } : null), [data])
  const { query, dropped, clearDropped } = useValidatedQuery('quantum', '', allowed)
  const type = query.get('type') ?? 'all'
  const state = (query.get('state') ?? 'all') as QState | 'all'
  const [sort, setSort] = useState<SortState>({ key: 'q', desc: true })
  const view = useMemo(() => {
    if (!data) return null
    const rows: Row[] = data.summary.projects.map((p) => {
      const s = data.scores.get(p.id)
      return { p, ...projectQuantum(data, p), q: s && s.status !== 'unscored' ? s.q : null, ready: !!s?.ready }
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
  // The state filter (design-3 §7.3.4) narrows the ranking table and its CSV only; the bar and chart stay whole.
  const tableRows = state === 'all' ? rows : rows.filter((r) => r.state === state)
  const readyN = rows.filter((r) => r.ready).length
  const name = (a: string) => data.algoById.get(a)?.name ?? a
  // Q desc (unscored last), then Shor count desc, then name.
  const defaultOrder = (a: Row, b: Row) => (b.q ?? -1) - (a.q ?? -1) || b.shor.length - a.shor.length || a.p.name.localeCompare(b.p.name)
  const base = [...tableRows].sort(defaultOrder)
  const score = (r: Row) => data.scores.get(r.p.id)
  const cols: Column<Row>[] = [
    { key: 'name', header: t('tbl.name'), width: 'minmax(150px, 1.4fr)', render: (r) => <ProjectName id={r.p.id} name={r.p.name} className="cell-strong" />, sort: (r) => r.p.name.toLowerCase() },
    { key: 'cat', header: t('tbl.type'), width: '130px', render: (r) => <span className="muted">{category(r.p.category)}</span>, sort: (r) => r.p.category },
    { key: 'grade', header: t('tbl.grade'), width: '84px', render: (r) => <GradeBadge grade={score(r)?.grade ?? null} scope={score(r)?.scope} size="sm" />,
      sort: (r) => { const s = score(r); return s?.grade ? GRADES.indexOf(s.grade) : 9 } },
    { key: 'q', header: t('dim.q'), width: '96px', align: 'right', render: (r) => <span className="num">{r.q ?? '—'}</span>, sort: (r) => r.q ?? -1 },
    { key: 'n', header: t('q.shorCount'), width: '96px', align: 'right', render: (r) => <span className="num">{r.shor.length}</span>, sort: (r) => r.shor.length },
    { key: 'list', header: t('q.shorNames'), width: 'minmax(180px, 2fr)', render: (r) => <span className="muted small ellipsis" title={r.shor.map(name).join(', ')}>{r.shor.map(name).join(', ') || '—'}</span> },
    { key: 'pq', header: t('q.pqPresent'), width: 'minmax(120px, 1fr)', render: (r) => <span className="small ellipsis">{r.pq.map(name).join(', ') || '—'}</span>, sort: (r) => r.pq.length },
    { key: 'ready', header: <span title={t('q.col.ready.d')}>{t('q.col.ready')}</span>, width: '110px', align: 'right',
      render: (r) => r.ready ? <span className="q-ready" aria-label={t('csv.yes')}>✓</span> : <span className="faint">—</span>, sort: (r) => Number(r.ready) },
  ]
  const ordered = sort?.key === 'q' && sort.desc ? base : sortRows(base, cols, sort)
  // Most used Shor-breakable primitives within the filter (projects with production evidence), ties by id.
  const use = new Map<string, number>()
  for (const r of rows) for (const a of r.shor) use.set(a, (use.get(a) ?? 0) + 1)
  const targets = [...use].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8)
  const setQuery = (k: 'type' | 'state', v: string) => {
    clearDropped()
    const next = { ...(type === 'all' ? {} : { type }), ...(state === 'all' ? {} : { state }), [k]: v }
    if (v === 'all') delete (next as Record<string, string>)[k]
    navigate(href(lang, 'quantum', '', Object.keys(next).length ? next : undefined), true)
  }
  const setType = (v: string) => setQuery('type', v)
  return (
    <div className="page">
      <PageHead kicker={t('nav.risk')} title={t('q.title')} lede={t('q.lede')} />
      <RelatedArticles refs={['quantum']} />
      {dropped.length > 0 && <Notice>{t('filter.ignored', { list: droppedText(dropped, lang === 'zh' ? '、' : ', ') })}</Notice>}
      <div className="q-top">
        <Select label={t('tbl.type')} value={type} onChange={setType} options={[{ value: 'all', label: t('filter.all') }, ...data.categories.map((c) => ({ value: c, label: category(c) }))]} />
        <ShareBar testid="q-headline" segments={QSTATES.map((k, i) => ({ key: k, label: t(`qs.${k}.long`), title: t(`qs.${k}`), value: heads[i], color: Q_COLOR[k] }))} />
      </div>
      <div className="panel-pair q-panels">
        <Panel title={t('q.byCategory')} lede={t('q.byCategory.d')} flush>
          <Chart option={option} height={80 + data.categories.length * 30} label={t('q.byCategory')}
            table={{ head: [t('tbl.type'), ...QSTATES.map((k) => t(`qs.${k}`))], rows: view.share.map((r) => [r.label, ...QSTATES.map((k) => num(r.counts[k]))]) }} />
        </Panel>
        <Panel title={t('q.migration')} lede={t('q.migration.d')} flush testid="migration-targets">
          <div className="table-scroll">
            <table className="table mig-table">
              <thead><tr><th>{t('q.col.primitive')}</th><th>{t('q.col.kind')}</th><th className="r">{t('q.col.users')}</th><th>{t('q.col.replacement')}</th></tr></thead>
              <tbody>
                {targets.map(([a, n]) => {
                  const al = data.algoById.get(a)!
                  const text = replacementKeys(al).map((k) => t(k)).join(' ')
                  return (
                    <tr key={a}>
                      <td><a className="cell-strong" href={href(lang, 'primitive', a)}>{al.name}</a></td>
                      <td className="muted">{t(replacementLabelKey(al))}</td>
                      <td className="r"><MiniBar value={n} max={targets[0]?.[1] ?? 0} color="var(--q-shor)" width={40} /></td>
                      <td className="muted small" title={text}>{text}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
      <Section title={t('q.ranking')} aside={<ExportButton view="quantum" releaseDate={data.summary.generated_at.slice(0, 10)} count={ordered.length}
        head={[...['id', 'name', 'type', 'grade', 'q', 'shorCount', 'shor', 'pq'].map((k) => t(`csv.${k}`)), 'ready']}
        rows={() => ordered.map((r) => [r.p.id, r.p.name, category(r.p.category), score(r)?.grade ?? '', r.q, r.shor.length, r.shor.map(name).join('; '), r.pq.map(name).join('; '), r.ready ? 1 : 0])} />}>
        <div className="q-state-bar">
          <Segmented label={t('q.state')} value={state} onChange={(v) => setQuery('state', v)}
            options={[{ value: 'all', label: <>{t('filter.all')} <span className="num">{num(rows.length)}</span></> },
              ...QSTATES.map((k, i) => ({ value: k, label: <>{t(`qs.${k}.short`)} <span className="num">{num(heads[i])}</span></> }))]} />
        </div>
        <p className="q-ready-line" data-testid="q-ready">{t('q.ready', { n: num(readyN) })} <a href={href(lang, 'method')}>{t('q.ready.method')} →</a></p>
        <Panel flush>
          <DataTable testid="quantum-table" rows={ordered} columns={cols} rowKey={(r) => r.p.id} onRow={(r) => navigate(href(lang, 'project', r.p.id))}
            sort={sort} onSort={setSort} minWidth={1010} sticky={1} maxHeight={560} />
        </Panel>
      </Section>
    </div>
  )
}
