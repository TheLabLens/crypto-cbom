import { useMemo, useState } from 'react'
import { sortRows, type Column, type SortState } from '../../components/DataTable'
import { ExportButton } from '../../components/ExportButton'
import { KV } from '../../components/KV'
import { Panel } from '../../components/Panel'
import { GradeBadge } from '../../components/report'
import { Notice } from '../../components/ui'
import { useT } from '../../i18n'
import { pkgLabels } from '../../lib/deps'
import { concernScope, inSection, scopeSize } from '../../lib/ethereum'
import { href, navigate } from '../../router'
import { TOUCH_NOTE } from './columns'
import { MatchBadge } from './Concerns'
import type { Model } from './model'
import { Quote } from './Quote'
import { AlgoLinks, EthTable, LibLink, ProjectCell, TouchNote } from './table'
/** Concerns the exchange section reuses, and the tab that shows the matching data (design-4 §8.4). */
const CEX_TAB: Record<string, string> = { 'proof-of-solvency': 'reserves', 'mpc-recovery': 'threshold' }

interface Row { pid: string; name: string; group: string; grade: string; algos: string[]; libs: string[] }

export function ConcernDetail({ m, id }: { m: Model; id: string }) {
  const { t, lang, num } = useT()
  const c = m.concern.get(id)!
  const [sort, setSort] = useState<SortState>({ key: 'group', desc: false })
  const groupTitle = (g: string) => m.group.get(g)?.title[lang] ?? g
  const rows = useMemo<Row[]>(() => c.projects.map(([pid, algos, libs]) => {
    const sc = m.idx.scores.get(pid)
    return { pid, name: m.idx.projectById.get(pid)?.name ?? pid, group: m.groupOf.get(pid) ?? '', algos, libs,
      grade: sc?.status === 'scored' && sc.grade ? sc.grade : '?' }
  }), [c, m])
  const groupOrder = new Map(m.eth.groups.map((g, i) => [g.id, i]))
  const cols: Column<Row>[] = [
    { key: 'name', header: t('kind.project'), width: 'minmax(190px, 1.2fr)', sort: r => r.name, render: r => <ProjectCell m={m} id={r.pid} /> },
    { key: 'group', header: t('eth.col.group'), width: '170px', sort: r => `${groupOrder.get(r.group) ?? 99}`.padStart(2, '0') + r.name,
      render: r => <span className="muted ellipsis">{groupTitle(r.group)}</span> },
    { key: 'grade', header: t('tbl.grade'), width: '76px', sort: r => r.grade, render: r => <GradeBadge grade={r.grade === '?' ? null : r.grade as never} size="sm" /> },
    { key: 'algos', header: t('eth.col.matchedAlgos'), width: 'minmax(220px, 1.3fr)', sort: r => r.algos.length, render: r => <AlgoLinks m={m} algos={r.algos} /> },
    { key: 'libs', header: t('eth.col.matchedLibs'), width: 'minmax(160px, 1fr)', sort: r => r.libs.length,
      render: r => r.libs.length ? <span className="bld-libs">{r.libs.map(l => <LibLink key={l} id={l} eco={false} />)}</span> : <span className="faint">—</span> },
  ]
  const libLabels = pkgLabels(c.libraries.map(([lib]) => lib))
  const scope = concernScope(m.eth, c)
  const release = m.idx.summary.generated_at.slice(0, 10)
  const back = href(lang, 'ethereum', '', { tab: 'concerns' })
  return (
    <div className="eth-concern" data-testid="eth-concern" data-concern={c.id}>
      <a className="bld-back" href={back}>← {t('eth.allConcerns')}</a>
      <Panel kicker={t('eth.concern')} title={c.title[lang]} actions={<MatchBadge match={c.match} />}>
        {!inSection(m.eth, c) && <Notice>{t('eth.cexNote')}</Notice>}
        {CEX_TAB[c.id] && <a className="path-section" href={href(lang, 'cex', '', { tab: CEX_TAB[c.id] })} data-testid="eth-cex-link">
          <span>{t('eth.cexSection')}</span><span className="arrow" aria-hidden="true">→</span></a>}
        <p className="eth-summary"><span className="tag">{t('eth.says')}</span> {c.summary[lang]}</p>
        <h4 className="eth-h4">{t('eth.quotes', { n: num(c.quotes.length) })}</h4>
        <div className="eth-quotes">{c.quotes.map((q, i) => <Quote key={i} m={m} q={q} />)}</div>
        <h4 className="eth-h4">{t('eth.mapping')}</h4>
        <p className="eth-summary">{c.mapping[lang]}</p>
        <KV cols={2} items={[
          { k: t('tbl.primitives'), v: <AlgoLinks m={m} algos={c.algos} n={8} />, wide: true },
          ...(c.libs.length ? [{ k: t('eth.libs'), v: <span className="bld-libs">{c.libs.map(l => <LibLink key={l} id={l} />)}</span>, wide: true }] : []),
          ...(c.tags.length ? [{ k: t('eth.tags'), v: <span>{c.tags.map(tag => t(`tag.${tag}`)).join(' · ')}</span> }] : []),
          ...(c.named.length ? [{ k: t('eth.named'), v: <span>{c.named.map(n => `${m.idx.projectById.get(n.project)?.name ?? n.project} (“${n.as}”, ${m.post.get(n.post)?.title ?? n.post})`).join(' · ')}</span>, wide: true }] : []),
          { k: t('eth.col.groups'), v: <span>{c.groups.length ? scope.map(groupTitle).join(' · ') : t('eth.allGroups')}</span>, wide: true },
        ]} />
      </Panel>
      <section className="eth-sub">
        <div className="bld-section-head"><h3 className="sub-h">{t('eth.touched', { n: num(c.projects.length), total: num(scopeSize(m.eth, c)) })}</h3>
          <ExportButton view={`ethereum-concern-${c.id}`} releaseDate={release} count={rows.length}
            head={[t('csv.projectId'), t('kind.project'), t('eth.col.group'), t('tbl.grade'), t('eth.col.matchedAlgos'), t('eth.col.matchedLibs')]}
            rows={() => sortRows(rows, cols, sort).map(r => [r.pid, r.name, r.group, r.grade, r.algos.join('; '), r.libs.join('; ')])} /></div>
        {rows.length
          ? <EthTable testid="eth-concern-projects" rows={rows} columns={cols} rowKey={r => r.pid} sort={sort} onSort={setSort}
              onRow={r => navigate(href(lang, 'project', r.pid))} maxHeight={560} minWidth={900} />
          : <Notice>{t('eth.empty')}</Notice>}
        <TouchNote k={TOUCH_NOTE} />
      </section>
      {c.libraries.length > 0 && <section className="eth-sub">
        <h3 className="sub-h">{t('eth.relatedLibs')}</h3>
        <div className="table-scroll"><table className="table bld-mini" data-testid="eth-concern-libs">
          <thead><tr><th>{t('kind.library')}</th><th className="r">{t('eth.col.libUsers')}</th><th className="r">{t('eth.col.libAlone')}</th></tr></thead>
          <tbody>{c.libraries.map(([lib, users, alone]) => <tr key={lib}><td><LibLink id={lib} label={libLabels.get(lib)} /></td>
            <td className="r num">{num(users)}</td><td className="r num">{alone ? num(alone) : '—'}</td></tr>)}</tbody>
        </table></div>
        <p className="muted small">{t('eth.relatedLibs.note')}</p>
      </section>}
      {(c.match === 'primitives' || c.match === 'tags') && <p className="muted" data-testid="eth-outside">
        {t('eth.outside', { n: num(c.outside) })}
        {c.algos[0] && <> <a href={href(lang, 'primitive', c.algos[0])}>{m.idx.algoById.get(c.algos[0])?.name ?? c.algos[0]} →</a></>}
        {c.match === 'tags' && c.tags[0] && <> <span className="muted">({t(`tag.${c.tags[0]}`)})</span></>}</p>}
    </div>
  )
}
