import { useMemo } from 'react'
import { DataTable, type Column } from '../components/DataTable'
import { ExportButton } from '../components/ExportButton'
import { KV } from '../components/KV'
import { Panel } from '../components/Panel'
import { GradeBadge } from '../components/report'
import { EvidenceStrip, Loading, PageHead, QuantumChip, StatStrip, useAsync } from '../components/ui'
import { EV, evidenceKinds, GRADES, loadIndexed, loadLibs, type Library } from '../data'
import { useT } from '../i18n'
import { replacementKeys } from '../lib/pq'
import { intakeUrlWith } from '../nav'
import { href, navigate, termHref } from '../router'
import { useStore } from '../store'

const CJK = /[\u2e80-\u9fff\uff00-\uffef]/

export default function PrimitivePage({ id }: { id: string }) {
  const idx = useAsync(loadIndexed, [])
  const libs = useAsync(loadLibs, [])
  const { t, lang, family, primitive, category, num } = useT()
  const mode = useStore((s) => s.mode)
  const view = useMemo(() => {
    if (!idx.data || !libs.data) return null
    const a = idx.data.algoById.get(id)
    if (!a) return null
    const users = idx.data.summary.projects.flatMap((p) => {
      const m = idx.data!.masks.get(p.id)?.get(id) ?? 0
      return m ? [{ p, m }] : []
    })
    const impl = libs.data.filter((l) => l.algos.includes(id)).sort((x, y) => y.projects.length - x.projects.length)
    return { a, users, impl }
  }, [idx.data, libs.data, id])
  if (!view || !idx.data) return <Loading error={idx.error ?? libs.error ?? (idx.data && libs.data ? new Error(id) : undefined)} />
  const { a, users, impl } = view
  const data = idx.data
  const score = (p: string) => data.scores.get(p)
  const strength = (m: number) => (m & EV.onchain ? 5 : 0) + (m & EV.source ? 4 : 0) + (m & EV.dep ? 2 : 0) + (m & EV.claim ? 3 : 0) + (m & EV.path ? 1 : 0)
  const userCols: Column<(typeof users)[number]>[] = [
    { key: 'name', header: t('tbl.name'), width: 'minmax(150px, 1.4fr)', render: (r) => <span className="cell-strong">{r.p.name}</span>, sort: (r) => r.p.name },
    { key: 'cat', header: t('tbl.category'), width: '120px', render: (r) => <span className="muted">{category(r.p.category)}</span>, sort: (r) => r.p.category },
    { key: 'grade', header: t('tbl.grade'), width: '84px', render: (r) => <GradeBadge grade={score(r.p.id)?.grade ?? null} scope={score(r.p.id)?.scope} size="sm" />,
      sort: (r) => { const s = score(r.p.id); return s?.grade ? GRADES.indexOf(s.grade) : 9 } },
    { key: 'ev', header: t('tbl.evidence'), width: 'minmax(170px, 1.6fr)', render: (r) => <EvidenceStrip mask={r.m} />, sort: (r) => strength(r.m) },
  ]
  const libCols: Column<Library>[] = [
    { key: 'name', header: t('tbl.name'), width: 'minmax(160px, 2fr)', render: (l) => <span className="cell-strong mono ellipsis">{l.name}</span>, sort: (l) => l.name },
    { key: 'eco', header: t('tbl.eco'), width: '118px', render: (l) => <span className="muted">{l.eco}</span>, sort: (l) => l.eco },
    { key: 'n', header: t('tbl.projects'), width: '96px', align: 'right', render: (l) => <span className="num">{num(l.projects.length)}</span>, sort: (l) => l.projects.length },
  ]
  const repl = replacementKeys(a)
  const riskLabel = (tag: string) => {
    const k = `risk.${tag}`
    const v = t(k)
    return v === k ? (mode === 'expert' ? tag : null) : v
  }
  const risks = a.risk.map((tag) => [tag, riskLabel(tag)] as const).filter(([, v]) => v)
  return (
    <div className="page">
      <PageHead kicker={`${t('kind.primitive')} · ${family(a.family)}`} title={a.name}>
        <div className="head-meta"><QuantumChip q={a.quantum} /><span className="muted">{primitive(a.primitive)}</span>{a.params && <span className="mono faint">{a.params}</span>}</div>
        <div className="head-actions">
          <a className="btn primary" href={href(lang, 'atlas', '', { focus: `primitive:${a.id}` })}>{t('p.inAtlas')} <span className="arrow">→</span></a>
          <a className="btn" href={intakeUrlWith('mapping', { target_id: a.id })} target="_blank" rel="noopener noreferrer">{t('lib.mapping')} <span className="arrow">↗</span></a>
        </div>
      </PageHead>
      <StatStrip items={[[users.length, t('stat.projects')], [impl.length, t('stat.libraries')],
        [users.filter((u) => u.m & EV.source).length, t('ev.source')], [users.filter((u) => u.m & EV.onchain).length, t('ev.onchain')]]} />
      <Panel className="fact-sheet" title={t('fact.sheet')}>
        <KV cols={2} items={[
          { k: t('prim.status'), testid: 'quantum-status', wide: true, v: <><QuantumChip q={a.quantum} /> {t(`qx.${a.quantum}`)}</> },
          ...(repl.length ? [{ k: t('pq.title'), testid: 'replacement', wide: true, v: <>
            {repl.map((k) => <p key={k}>{t(k)}</p>)}
            <p className="faint small">{t('pq.source')} <a href={termHref(lang, 'pqc')}>{t('page.glossary')} →</a></p>
          </> }] : []),
          { k: t('a.family'), v: family(a.family) },
          { k: t('a.primitive'), v: primitive(a.primitive) },
          { k: t('a.params'), v: a.params ? <span className="mono">{a.params}</span> : <span className="faint">—</span> },
          { k: t('a.assumption'), v: <span lang={lang === 'zh' && !CJK.test(a.assumption) ? 'en' : undefined}>{a.assumption}</span> },
          { k: t('a.ref'), v: a.ref ? <a href={a.ref}>{a.ref}</a> : <span className="faint">—</span> },
          ...(risks.length ? [{ k: t('prim.risk'), v: <span className="chips">{risks.map(([tag, label]) => <span key={tag} className="chip" style={{ ['--c' as string]: 'var(--text-2)' }} title={mode === 'expert' ? tag : undefined}>{label}</span>)}</span> }] : []),
        ]} />
      </Panel>
      <div className="two-col section">
        <Panel flush title={t('a.projects')} actions={
          <ExportButton view={`primitive-${a.id}`} releaseDate={data.summary.generated_at.slice(0, 10)} count={users.length}
            head={['projectId', 'project', 'type', 'grade', 'evidence'].map((k) => t(`csv.${k}`))}
            rows={() => users.map((r) => [r.p.id, r.p.name, category(r.p.category), score(r.p.id)?.grade ?? '', evidenceKinds(r.m).map((k) => t(`ev.${k}`)).join('; ')])} />
        }>
          {users.length ? <DataTable testid="users-table" rows={users} columns={userCols} rowKey={(r) => r.p.id} onRow={(r) => navigate(href(lang, 'project', r.p.id))} initialSort={{ key: 'ev', desc: true }} maxHeight={520} minWidth={520} sticky={1} /> : <p className="faint">{t('a.none')}</p>}
        </Panel>
        <Panel flush title={t('a.libs')}>
          <DataTable testid="library-table" rows={impl} columns={libCols} rowKey={(l) => l.id} onRow={(l) => navigate(href(lang, 'library', l.id))} initialSort={{ key: 'n', desc: true }} maxHeight={520} minWidth={360} sticky={1} />
        </Panel>
      </div>
    </div>
  )
}
