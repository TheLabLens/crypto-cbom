import { useMemo } from 'react'
import { DataTable, type Column } from '../components/DataTable'
import { EvidenceChips, Loading, PageHead, QuantumChip, StatStrip, useAsync } from '../components/ui'
import { EV, loadIndexed, loadLibs, type Library } from '../data'
import { useT } from '../i18n'
import { href, navigate } from '../router'

export default function PrimitivePage({ id }: { id: string }) {
  const idx = useAsync(loadIndexed, [])
  const libs = useAsync(loadLibs, [])
  const { t, lang, family, primitive, category, num } = useT()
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
  if (!view) return <Loading error={idx.error ?? libs.error ?? (idx.data && libs.data ? new Error(id) : undefined)} />
  const { a, users, impl } = view
  const strength = (m: number) => (m & EV.onchain ? 5 : 0) + (m & EV.source ? 4 : 0) + (m & EV.dep ? 2 : 0) + (m & EV.claim ? 3 : 0) + (m & EV.path ? 1 : 0)
  const userCols: Column<(typeof users)[number]>[] = [
    { key: 'name', header: t('tbl.name'), width: 'minmax(160px, 1.4fr)', render: (r) => <span className="cell-strong">{r.p.name}</span>, sort: (r) => r.p.name },
    { key: 'cat', header: t('tbl.category'), width: '120px', render: (r) => <span className="muted">{category(r.p.category)}</span>, sort: (r) => r.p.category },
    { key: 'ev', header: t('tbl.evidence'), width: 'minmax(220px, 2fr)', render: (r) => <EvidenceChips mask={r.m} />, sort: (r) => strength(r.m) },
  ]
  const libCols: Column<Library>[] = [
    { key: 'name', header: t('tbl.name'), width: 'minmax(160px, 2fr)', render: (l) => <span className="cell-strong mono">{l.name}</span>, sort: (l) => l.name },
    { key: 'eco', header: t('tbl.eco'), width: '100px', render: (l) => <span className="muted">{l.eco}</span>, sort: (l) => l.eco },
    { key: 'n', header: t('tbl.projects'), width: '90px', align: 'right', render: (l) => <span className="num">{num(l.projects.length)}</span>, sort: (l) => l.projects.length },
  ]
  return (
    <div className="page">
      <PageHead kicker={`${t('kind.primitive')} · ${family(a.family)}`} title={a.name}>
        <div className="head-meta"><QuantumChip q={a.quantum} /><span className="muted">{primitive(a.primitive)}</span>{a.params && <span className="mono faint">{a.params}</span>}</div>
        <div className="head-actions"><a className="btn primary" href={href(lang, 'atlas', '', { focus: `primitive:${a.id}` })}>{t('p.inAtlas')} <span className="arrow">→</span></a></div>
      </PageHead>
      <StatStrip items={[[users.length, t('stat.projects')], [impl.length, t('stat.libraries')],
        [users.filter((u) => u.m & EV.source).length, t('ev.source')], [users.filter((u) => u.m & EV.onchain).length, t('ev.onchain')]]} />
      <dl className="kv">
        <dt>{t('a.assumption')}</dt><dd>{a.assumption}</dd>
        {a.ref && <><dt>{t('a.ref')}</dt><dd><a href={a.ref}>{a.ref}</a></dd></>}
        {a.risk.length > 0 && <><dt>risk</dt><dd className="mono small">{a.risk.join(' · ')}</dd></>}
      </dl>
      <div className="two-col section">
        <div>
          <h2 className="sub-h">{t('a.projects')}</h2>
          {users.length ? <DataTable rows={users} columns={userCols} rowKey={(r) => r.p.id} onRow={(r) => navigate(href(lang, 'project', r.p.id))} initialSort={{ key: 'ev', desc: true }} height={520} /> : <p className="faint">{t('a.none')}</p>}
        </div>
        <div>
          <h2 className="sub-h">{t('a.libs')}</h2>
          <DataTable rows={impl} columns={libCols} rowKey={(l) => l.id} onRow={(l) => navigate(href(lang, 'library', l.id))} initialSort={{ key: 'n', desc: true }} height={520} />
        </div>
      </div>
    </div>
  )
}
