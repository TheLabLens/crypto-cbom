import { Panel } from '../../components/Panel'
import { GradeBadge } from '../../components/report'
import { Term } from '../../components/Term'
import { MiniBar } from '../../components/viz'
import { useT } from '../../i18n'
import { overviewFacts } from '../../lib/funders'
import { href, navigate } from '../../router'
import { Row } from '../ethereum/table'
import { Gaps, KindChip, LibLink, usePts, type Model } from './shared'

export function Overview({ m }: { m: Model }) {
  const { t, lang, num } = useT()
  const { pts, share } = usePts()
  const f = overviewFacts(m.d)
  const tab = (id: string, extra?: Record<string, string>) => href(lang, 'funders', '', { tab: id, ...extra })
  const libs = m.rows.slice(0, 5)
  const maxPts = Math.max(1, ...libs.map(r => r.points))
  const dirs = m.order.filter(d => d.points != null).slice(0, 5)
  const maxDir = Math.max(1, ...dirs.map(d => d.points ?? 0))
  const top = f.topResearch
  return (
    <Panel flush className="bld-overview fund-overview">
      <dl className="report-rows">
        <Row q={t('fund.ov.q1')} more={tab('libraries')}>
          <p>{t('fund.ov.a1', { n: num(f.libs), top10: share(f.top10Share), shor: share(f.sShare), base: share(f.prodShare) })} <Term id="modelled-risk-points" /></p>
          <div className="table-scroll"><table className="table bld-mini" data-testid="fund-ov-libs" style={{ minWidth: 560 }}>
            <thead><tr><th>{t('kind.library')}</th><th>{t('fund.col.points')}</th><th className="r">{t('bld.col.aloneBy')}</th>
              <th className="r">{t('fund.col.users')}</th><th className="r">{t('fund.col.direct')}</th></tr></thead>
            <tbody>{libs.map(r => <tr key={r.id} className="clickable" onClick={() => navigate(href(lang, 'builders', '', { tab: 'impact', lib: r.id }))}>
              <td><LibLink m={m} id={r.id} /></td>
              <td><MiniBar value={r.points} max={maxPts} color="var(--grade-E)" width={64} format={v => pts(v)} /></td>
              <td className="r num">{num(r.alone)}</td><td className="r num">{num(r.users)}</td><td className="r num">{num(r.direct)}</td>
            </tr>)}</tbody>
          </table></div>
        </Row>
        <Row q={t('fund.ov.q2')} more={tab('research')}>
          <p>{top ? t('fund.ov.a2', { n: num(f.directions), measured: num(f.measured), title: top.title[lang], events: num(top.events), prod: num(top.prod), points: pts(top.points) })
            : t('fund.ov.a2none', { n: num(f.directions) })}</p>
          <div className="table-scroll"><table className="table bld-mini" data-testid="fund-ov-dirs" style={{ minWidth: 560 }}>
            <thead><tr><th>{t('fund.col.direction')}</th><th>{t('fund.col.kind')}</th><th className="r">{t('fund.col.events')}</th><th>{t('fund.col.points')}</th></tr></thead>
            <tbody>{dirs.map(d => <tr key={d.id} className="clickable" onClick={() => navigate(tab('research', { direction: d.id }))}>
              <td className="cell-strong">{d.title[lang]}</td><td><KindChip kind={d.kind} /></td>
              <td className="r num">{num(d.events)}</td>
              <td><MiniBar value={d.points} max={maxDir} color="var(--accent)" width={64} format={v => pts(v)} /></td>
            </tr>)}</tbody>
          </table></div>
          <p className="muted small">{t('fund.ov.open', { n: num(f.openQuestions) })}</p>
        </Row>
        <Row q={t('fund.ov.q3')}>
          <p>{t('fund.ov.a3', { rho: f.spearman.toFixed(2), q: num(f.qCeiling), graded: num(f.graded) })}</p>
          <div className="table-scroll"><table className="table bld-mini" data-testid="fund-ov-grades" style={{ minWidth: 420 }}>
            <thead><tr><th>{t('tbl.grade')}</th><th className="r">{t('fund.col.projects')}</th><th className="r">{t('fund.col.medPrims')}</th><th className="r">{t('fund.col.medLibs')}</th></tr></thead>
            <tbody>{m.d.grades.map(([g, n, prims, libsN]) => <tr key={g}>
              <td><GradeBadge grade={g as never} size="sm" /></td><td className="r num">{num(n)}</td>
              <td className="r num">{num(prims)}</td><td className="r num">{num(libsN)}</td></tr>)}</tbody>
          </table></div>
          <ul className="bld-related fund-links" data-testid="fund-ov-projects">
            <li><a href={href(lang, 'quantum', '', { state: 'exposed_pq' })}>{t('fund.ov.l1')} →</a></li>
            <li><a href={href(lang, 'builders', '', { tab: 'single' })}>{t('fund.ov.l2')} →</a></li>
            <li><a href={tab('research')}>{t('fund.ov.l3')} →</a></li>
          </ul>
        </Row>
        <Row q={t('fund.ov.q4')}>
          <Gaps m={m} />
        </Row>
      </dl>
    </Panel>
  )
}
