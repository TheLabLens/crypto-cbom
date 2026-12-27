import { useMemo, type ReactNode } from 'react'
import { Icon } from '../../components/Icons'
import { Panel } from '../../components/Panel'
import { Term } from '../../components/Term'
import { MiniBar } from '../../components/viz'
import { useT } from '../../i18n'
import { carriers, coverage, pkgEco, pkgName } from '../../lib/deps'
import { href } from '../../router'
import { uniq, type Model } from './model'

function Row({ q, children, more }: { q: string; children: ReactNode; more?: string }) {
  const { t } = useT()
  return (
    <div className="report-row">
      <dt>{q}</dt>
      <dd className="bld-answer">
        {children}
        {more && <a className="bld-more" href={more}>{t('common.more')} →</a>}
      </dd>
    </div>
  )
}

export function Overview({ m }: { m: Model }) {
  const { t, lang, num, pct } = useT()
  const { ix } = m
  const name = (i: number) => pkgName(ix.d.pkgs[i])
  const data = useMemo(() => {
    const reach = [...ix.users].map(([lib, users]) => ({
      lib, n: users.size, direct: [...users.values()].filter(k => k === 0).length,
      alone: new Set((ix.alone.get(lib) ?? []).map(a => a.project)).size,
    })).sort((a, b) => b.n - a.n || name(a.lib).localeCompare(name(b.lib)))
    const alone = [...ix.alone].map(([lib, rows]) => ({
      lib, n: new Set(rows.map(r => r.project)).size, fns: uniq(rows.map(r => r.cls).filter(Boolean) as string[]),
    })).sort((a, b) => b.n - a.n || name(a.lib).localeCompare(name(b.lib)))
    const general = carriers(ix, m.isCrypto).filter(c => !c.crypto)
    return { reach, alone, general, cov: coverage(ix) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ix, m.isCrypto])
  const { reach, alone, general, cov } = data
  const impact = (id: string) => href(lang, 'builders', '', { tab: 'impact', lib: id })
  const libLink = (i: number) => {
    const id = ix.d.pkgs[i]
    return <a className="mono" href={impact(id)} title={id}>{name(i)}</a>
  }
  const top = reach[0], gTop = general[0]
  return (
    <Panel flush className="bld-overview">
      <dl className="report-rows">
        {top && <Row q={t('bld.ov.q1')} more={href(lang, 'builders', '', { tab: 'impact' })}>
          <p>{t('bld.ov.a1', { lib: name(top.lib), n: num(top.n), d: num(top.direct) })}</p>
          <div className="table-scroll"><table className="table bld-mini">
            <thead><tr><th>{t('kind.library')}</th><th className="r">{t('bld.col.projects')}</th><th className="r">{t('bld.kind.direct')}</th><th className="r">{t('bld.col.alone')}</th></tr></thead>
            <tbody>{reach.slice(0, 5).map(r => <tr key={r.lib}><td>{libLink(r.lib)} <span className="cat-eco">{pkgEco(ix.d.pkgs[r.lib])}</span></td>
              <td className="r num">{num(r.n)}</td><td className="r num">{num(r.direct)}</td><td className="r num">{r.alone ? num(r.alone) : '—'}</td></tr>)}</tbody>
          </table></div>
        </Row>}
        <Row q={t('bld.ov.q2')} more={href(lang, 'builders', '', { tab: 'single' })}>
          <p>{t('bld.ov.a2', { libs: num(ix.alone.size), projects: num(ix.aloneByProject.size) })} <Term id="single-point" /></p>
          <div className="table-scroll"><table className="table bld-mini">
            <thead><tr><th>{t('kind.library')}</th><th className="r">{t('bld.col.aloneBy')}</th><th>{t('bld.col.functions')}</th></tr></thead>
            <tbody>{alone.slice(0, 5).map(r => <tr key={r.lib}><td>{libLink(r.lib)} <span className="cat-eco">{pkgEco(ix.d.pkgs[r.lib])}</span></td>
              <td className="r num">{num(r.n)}</td><td className="muted">{r.fns.map(f => t(`fn.${f}`)).join(' · ')}</td></tr>)}</tbody>
          </table></div>
        </Row>
        {gTop && <Row q={t('bld.ov.q3')} more={href(lang, 'builders', '', { tab: 'chains' })}>
          <p>{t('bld.ov.a3', { pkg: name(gTop.pkg), n: num(gTop.projects), libs: num(gTop.libs.length) })} <Term id="carrier-package" /></p>
          <div className="table-scroll"><table className="table bld-mini">
            <thead><tr><th>{t('bld.col.carrier')}</th><th className="r">{t('bld.col.reached')}</th><th>{t('bld.col.pulls')}</th></tr></thead>
            <tbody>{general.slice(0, 5).map(c => <tr key={c.pkg}><td><span className="mono" title={ix.d.pkgs[c.pkg]}>{name(c.pkg)}</span> <span className="cat-eco">{pkgEco(ix.d.pkgs[c.pkg])}</span></td>
              <td className="r num">{num(c.projects)}</td>
              <td className="bld-libs">{c.libs.slice(0, 3).map(l => <span key={l.pkg}>{libLink(l.pkg)}</span>)}{c.libs.length > 3 && <span className="faint">+{c.libs.length - 3}</span>}</td></tr>)}</tbody>
          </table></div>
          <p className="muted small">{t('bld.reached.note')}</p>
        </Row>}
        <Row q={t('bld.ov.q4')}>
          <p>{t('bld.ov.a4', { with: num(cov.withParent), pairs: num(cov.pairs), pct: pct(cov.pairs ? cov.withParent / cov.pairs : 0) })}</p>
          <div className="table-scroll"><table className="table bld-mini" data-testid="bld-coverage">
            <thead><tr><th>{t('tbl.eco')}</th><th className="r">{t('bld.col.pairs')}</th><th className="r">{t('bld.col.withParent')}</th><th>{t('bld.col.share')}</th></tr></thead>
            <tbody>{cov.byEco.map(e => <tr key={e.eco}><td className="mono">{e.eco}</td><td className="r num">{num(e.pairs)}</td><td className="r num">{num(e.withParent)}</td>
              <td><MiniBar value={e.withParent} max={e.pairs} color="var(--ev-dep)" width={80} format={v => pct(e.pairs ? v / e.pairs : 0)} /></td></tr>)}</tbody>
          </table></div>
          <p className="muted small">{t('bld.ov.note', { ecos: cov.byEco.filter(e => e.pairs && !e.withParent).map(e => e.eco).join(', ') || '—' })}</p>
        </Row>
        <Row q={t('bld.ov.q5')}>
          <ul className="bld-related">
            {top && <li><a href={href(lang, 'atlas', '', { focus: `library:${ix.d.pkgs[top.lib]}` })}><Icon name="atlas" />{t('nav.atlas')}</a><span className="muted">{t('bld.rel.atlas', { lib: name(top.lib) })}</span></li>}
            <li><a href={href(lang, 'libraries', '', { single: 'true' })}><Icon name="libraries" />{t('nav.libraries')}</a><span className="muted">{t('bld.rel.libraries')}</span></li>
            <li><a href={href(lang, 'flow')}><Icon name="flow" />{t('page.flow')}</a><span className="muted">{t('bld.rel.flow')}</span></li>
            <li><a href={href(lang, 'matrix')}><Icon name="matrix" />{t('page.matrix')}</a><span className="muted">{t('bld.rel.matrix')}</span></li>
            <li><a href={href(lang, 'method', '', { tab: 'method' })}><Icon name="method" />{t('nav.method')}</a><span className="muted">{t('bld.rel.method')}</span></li>
            <li><a href={href(lang, 'for', 'researcher')}><Icon name="for" />{t('aud.researcher.title')}</a><span className="muted">{t('bld.rel.guide')}</span></li>
          </ul>
        </Row>
      </dl>
    </Panel>
  )
}
