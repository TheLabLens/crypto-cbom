import { Panel } from '../../components/Panel'
import { GradeBadge } from '../../components/report'
import { Term } from '../../components/Term'
import { GRADES } from '../../data'
import { useT } from '../../i18n'
import { capKnown } from '../../lib/funders'
import { href } from '../../router'
import { Gaps, type Model } from './shared'

export function Method({ m }: { m: Model }) {
  const { t, lang, num, category } = useT()
  const c = m.d.counts
  const k = m.d.constants
  const fmt = (v: number | null | undefined) => v == null ? '—' : v.toFixed(2)
  const roles = Object.entries(k.role_weight).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const cats = Object.entries(m.d.grade_cats)
  return <>
    <Panel title={t('fund.m.rules')} testid="fund-rules">
      <ol className="fund-rules">
        <li>{t('fund.m.event')} <Term id="modelled-risk-points" /></li>
        <li>{t('fund.m.lib')}</li>
        <li>{t('fund.m.dir')}</li>
        <li>{t('fund.m.prod')}</li>
        <li>{t('fund.m.noWeights')}</li>
      </ol>
      <h4 className="eth-h4">{t('fund.m.constants')}</h4>
      <div className="table-scroll"><table className="table bld-mini" data-testid="fund-constants" style={{ minWidth: 520 }}>
        <thead><tr><th>{t('fund.m.constant')}</th><th className="r">{t('fund.m.value')}</th></tr></thead>
        <tbody>
          <tr><td>{t('fund.m.lq')}</td><td className="r num">{fmt(k.lambda_quantum)}</td></tr>
          <tr><td>{t('fund.m.ll')}</td><td className="r num">{fmt(k.lambda_library)}</td></tr>
          <tr><td>{t('fund.m.screen')}</td><td className="r num">u ≥ {fmt(k.min_usage)} · d ≥ {fmt(k.min_damage)}</td></tr>
          <tr><td>{t('fund.m.fragility')}</td><td className="r num">{Object.entries(k.fragility).map(([n, v]) => `${n} ${fmt(v)}`).join(' · ')}</td></tr>
          <tr><td>{t('fund.m.roles')}</td><td className="r num fund-roles">{roles.map(([n, v]) => `${n} ${fmt(v)}`).join(' · ')}</td></tr>
        </tbody>
      </table></div>
      <p className="muted small"><a href={href(lang, 'method')}>{t('fund.m.modelLink')} →</a></p>
      <p className="fund-cap" data-testid="fund-cap">{capKnown(m.d)
        ? t('fund.m.cap', { max: num(k.max_event_rows), s: num(c.dropped_s), f: num(c.dropped_f) })
        : t('fund.m.capUnknown', { max: num(k.max_event_rows) })}</p>
    </Panel>
    <Panel title={t('fund.m.grades')} flush testid="fund-grades">
      <p className="muted small cex-pad">{t('fund.m.gradesLede')}</p>
      <div className="table-scroll"><table className="table bld-mini" data-testid="fund-grade-table" style={{ minWidth: 620 }}>
        <thead><tr><th>{t('tbl.grade')}</th><th className="r">{t('fund.col.projects')}</th><th className="r">{t('fund.col.medPrims')}</th>
          <th className="r">{t('fund.col.medLibs')}</th><th className="r">{t('fund.col.medRepos')}</th><th className="r">Q</th><th className="r">S</th><th className="r">F</th></tr></thead>
        <tbody>{m.d.grades.map(([g, n, ...rest]) => <tr key={g}>
          <td><GradeBadge grade={g as never} size="sm" /></td><td className="r num">{num(n)}</td>
          {rest.map((v, i) => <td key={i} className="r num">{num(v)}</td>)}</tr>)}</tbody>
      </table></div>
      <p className="cex-pad" data-testid="fund-spearman">{t('fund.m.spearman', { rho: c.spearman.toFixed(2), graded: num(c.graded) })}</p>
      <p className="cex-pad" data-testid="fund-qceiling">{t('fund.m.qceiling', { n: num(c.q_ceiling), graded: num(c.graded), max: Math.round(100 * k.lambda_quantum) })}</p>
      <h4 className="eth-h4 cex-pad">{t('fund.m.byCat')}</h4>
      <div className="table-scroll"><table className="table bld-mini" data-testid="fund-grade-cats" style={{ minWidth: 560 }}>
        <thead><tr><th>{t('tbl.category')}</th>{GRADES.map(g => <th key={g} className="r">{g}</th>)}<th className="r">{t('fund.m.total')}</th></tr></thead>
        <tbody>{cats.map(([cat, row]) => <tr key={cat}><td>{category(cat)}</td>{row.map((v, i) => <td key={i} className="r num">{num(v)}</td>)}
          <td className="r num cell-strong">{num(row.reduce((a, b) => a + b, 0))}</td></tr>)}</tbody>
      </table></div>
      <p className="muted small cex-pad">{t('fund.m.whyNot')}</p>
    </Panel>
    <Panel title={t('fund.m.gaps')} testid="fund-method-gaps">
      <Gaps m={m} />
      <p className="fund-advice" data-testid="fund-not-advice">{t('fund.notAdvice')}</p>
    </Panel>
  </>
}
