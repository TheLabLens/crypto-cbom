import { useMemo } from 'react'
import { Panel } from '../../components/Panel'
import { Term } from '../../components/Term'
import { QuantumChip } from '../../components/ui'
import { MiniBar } from '../../components/viz'
import { useT } from '../../i18n'
import type { AloneRow, CexClaim } from '../../lib/cex'
import { href } from '../../router'
import { chainsColumn } from './columns'
import type { Model } from './model'
import { AlgoLinks, CexTable, CodeQuote, LibLink, ProjectCell, RepoCell } from './shared'

type Scheme = [string, number, string[]]

export function Keys({ m }: { m: Model }) {
  const { t, lang, num } = useT()
  const api = m.d.claims.filter(c => c.role === 'api_auth')
  const order = new Map(m.d.members.map((x, i) => [x.id, i]))
  api.sort((a, b) => (order.get(a.project)! - order.get(b.project)!) || a.id.localeCompare(b.id))
  const chains = m.d.counts.chains
  const alone = useMemo(() => m.d.members.flatMap(x => x.alone.map(a => [x.id, ...a] as [string, ...AloneRow])), [m])
  const q = (id: string) => m.idx.algoById.get(id)?.quantum ?? 'unknown'
  const name = (id: string) => m.idx.projectById.get(id)?.name ?? id
  return <>
    <Panel title={t('cex.keys.api')} count={`${num(api.length)} · ${num(new Set(api.map(c => c.project)).size)}`} flush testid="cex-api">
      <div className="table-scroll"><table className="table bld-mini cex-wrap" style={{ minWidth: 860 }}>
        <thead><tr><th>{t('cex.col.exchange')}</th><th>{t('cex.col.signed')}</th><th>{t('cex.col.algo')}</th><th>{t('cex.col.repo')}</th><th>{t('cex.col.evidence')}</th></tr></thead>
        <tbody>{api.map((c: CexClaim) => <tr key={c.id}>
          <td><ProjectCell m={m} id={c.project} /></td>
          <td className="cex-context">{c.context}</td>
          <td><span className="cex-algo"><AlgoLinks m={m} algos={[c.algo]} /> <QuantumChip q={q(c.algo)} /></span></td>
          <td><RepoCell m={m} id={c.repo} /></td>
          <td><CodeQuote quote={c.quote} url={c.url} /></td>
        </tr>)}</tbody>
      </table></div>
      <p className="muted small cex-pad">{t('cex.keys.apiNote')} <Term id="hmac" /></p>
    </Panel>
    <Panel title={t('cex.keys.schemes')} count={num(m.d.schemes.length)} flush testid="cex-schemes">
      <p className="muted small cex-pad">{t('cex.keys.schemesLede', { chains: num(chains), node: num(m.d.counts.chains_node), signing: num(m.d.counts.chains_signing) })}</p>
      <CexTable<Scheme> testid="cex-schemes-table" rows={m.d.schemes} rowKey={r => r[0]} minWidth={640} maxHeight={12 * 44 + 48}
        columns={[
          { key: 'algo', header: t('cex.col.primitive'), width: 'minmax(180px, 1.4fr)', sort: r => r[0], render: r => <AlgoLinks m={m} algos={[r[0]]} /> },
          { key: 'q', header: t('tbl.quantum'), width: '130px', sort: r => q(r[0]), render: r => <QuantumChip q={q(r[0])} /> },
          chainsColumn<Scheme>(t, { value: r => r[1], cell: n => <MiniBar value={n} max={chains} color="var(--accent)" width={64} format={v => `${num(v)} / ${num(chains)}`} /> }),
          { key: 'stacks', header: t('cex.col.stacks'), width: 'minmax(220px, 2fr)', align: 'left', sort: r => r[2].length, render: r => r[2].length
            ? <span className="cex-stacks"><span className="num cell-strong">{num(r[2].length)}</span>
              {r[2].map(p => <a key={p} href={href(lang, 'project', p)} onClick={e => e.stopPropagation()}>{name(p)}</a>)}</span>
            : <span className="faint">0</span> },
        ]} />
    </Panel>
    <Panel title={t('cex.keys.alone')} count={`${num(m.d.counts.alone_pairs)} · ${num(m.d.counts.alone_projects)}`} flush testid="cex-alone">
      <div className="table-scroll"><table className="table bld-mini" style={{ minWidth: 640 }}>
        <thead><tr><th>{t('kind.library')}</th><th>{t('cex.col.exchange')}</th><th>{t('cex.col.primitive')}</th><th>{t('cex.col.function')}</th><th className="r">{t('cex.col.points')}</th></tr></thead>
        <tbody>{alone.map(([p, lib, algo, cls, zone, pts]) => <tr key={p + lib + algo}>
          <td><LibLink m={m} id={lib} /></td>
          <td><ProjectCell m={m} id={p} /></td>
          <td><AlgoLinks m={m} algos={[algo]} /></td>
          <td className="muted">{[cls && t(`fn.${cls}`), zone && t(`purpose.${zone}`)].filter(Boolean).join(' · ') || '—'}</td>
          <td className="r num">{pts.toFixed(1)}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="muted small cex-pad">{t('cex.keys.aloneNote')} <Term id="single-point" /></p>
    </Panel>
  </>
}
