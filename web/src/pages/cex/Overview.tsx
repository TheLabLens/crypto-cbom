import { Icon } from '../../components/Icons'
import { Tip } from '../../components/kit'
import { Panel } from '../../components/Panel'
import { GradeBadge } from '../../components/report'
import { Term } from '../../components/Term'
import { MiniBar } from '../../components/viz'
import { GRADES } from '../../data'
import { useT } from '../../i18n'
import { overviewFacts } from '../../lib/cex'
import { href, navigate } from '../../router'
import { Row } from '../ethereum/table'
import { repoName, type Model } from './model'
import { ProjectCell } from './shared'

export function Overview({ m }: { m: Model }) {
  const { t, lang, num, category } = useT()
  const f = overviewFacts(m.d)
  const tab = (id: string) => href(lang, 'cex', '', { tab: id })
  const maxLibs = Math.max(1, ...m.rows.map(r => r.m.libs))
  const include = new Map(m.d.include.map(i => [i.id, i]))
  const name = (id: string) => m.idx.projectById.get(id)?.name ?? id
  const purposes = (r: (typeof m.rows)[number]) => r.m.repos.map(x => `${repoName(x[0])} · ${t(`purpose.${x[1]}`)}${x[2] === null ? ` · ${t('cex.repo.off')}` : ''}`)
  return (
    <Panel flush className="bld-overview cex-overview">
      <dl className="report-rows">
        <Row q={t('cex.ov.q1')}>
          <p>{t('cex.ov.a1', { members: num(f.members), cex: num(f.cex), custody: num(f.custody) })}{f.included > 0 && t('cex.ov.a1Included', { included: num(f.included) })}</p>
          <p data-testid="cex-coverage">{t('cex.ov.coverage', { repos: num(f.repos), scanned: num(f.scanned), none: num(f.noManifest), off: num(f.inactive) })}</p>
          <div className="table-scroll"><table className="table bld-mini" data-testid="cex-members" style={{ minWidth: 820 }}>
            <thead><tr><th>{t('tbl.name')}</th><th>{t('cex.col.type')}</th><th className="r">{t('cex.col.repos')}</th>
              <th>{t('cex.col.libs')}</th><th className="r">{t('tbl.primitives')}</th><th>{t('tbl.grade')}</th><th className="r">R</th></tr></thead>
            <tbody>{m.rows.map(r => {
              const inc = include.get(r.m.id)
              return <tr key={r.m.id} className="clickable" onClick={() => navigate(href(lang, 'project', r.m.id))}>
                <td><span className="cex-name"><ProjectCell m={m} id={r.m.id} />
                  {inc && <Tip content={inc.why[lang]}><span className="chip cex-listed" data-testid="cex-listed" tabIndex={0}>{t('cex.listed')}</span></Tip>}</span></td>
                <td className="muted">{r.category ? category(r.category) : '—'}</td>
                <td className="r num"><Tip content={<span className="cex-tip">{purposes(r).map(x => <span key={x}>{x}</span>)}</span>}>
                  <span tabIndex={0}>{num(r.scanned)} / {num(r.m.repos.length)}</span></Tip></td>
                <td><MiniBar value={r.m.libs} max={maxLibs} color="var(--accent)" width={64} format={v => num(v)} /></td>
                <td className="r num">{num(r.m.algos)}</td>
                <td><GradeBadge grade={r.grade} scope={r.score?.scope} size="sm" /></td>
                <td className="r num">{r.score && r.score.status !== 'unscored' ? r.score.r.toFixed(1) : '—'}</td>
              </tr>
            })}</tbody>
          </table></div>
          <p className="muted small" data-testid="cex-grade-note">{t('cex.ov.gradeNote')} <Term id="assessment-scope" /></p>
          {m.d.affiliated.length > 0 && <p className="muted small">{t('cex.ov.affiliated')}{' '}
            {m.d.affiliated.map(([p, rel, other, url], i) => <span key={p + other}>{i > 0 && (lang === 'zh' ? '；' : '; ')}
              <a href={href(lang, 'project', p)}>{name(p)}</a> <span className="faint">({t(`cex.rel.${rel}`, { who: name(other) })}</span>
              {' '}<a href={url} target="_blank" rel="noopener noreferrer" className="faint">↗</a><span className="faint">)</span></span>)}</p>}
        </Row>
        <Row q={t('cex.ov.q2')} more={tab('keys')}>
          <p>{t('cex.ov.a2', { n: num(f.apiProjects), sym: num(f.apiSymmetric), asym: num(f.apiAsymmetric) })} <Term id="hmac" /></p>
        </Row>
        <Row q={t('cex.ov.q3')} more={tab('threshold')}>
          <p>{t('cex.ov.a3', { n: num(f.thresholdProjects), claims: num(f.thresholdClaims), catalog: num(f.thresholdCatalog) })} <Term id="threshold-signature" /></p>
        </Row>
        <Row q={t('cex.ov.q4')} more={tab('reserves')}>
          <p>{t('cex.ov.a4', { n: num(f.reservesProjects), cex: num(f.cex), repos: num(f.reservesRepos) })} <Term id="proof-of-reserves" /></p>
        </Row>
        <Row q={t('cex.ov.q5')} more={tab('quantum')}>
          <p>{t('cex.ov.a5', { exposed: num(f.exposed), members: num(f.members), pq: num(f.withPq), chains: num(f.pqSigChains), stacks: num(f.pqSigStacks) })}</p>
          <p className="muted small">{t('cex.ov.grades')} {GRADES.map(g => `${g} ${num(m.rows.filter(r => r.grade === g).length)}`).join(' · ')}</p>
        </Row>
        <Row q={t('cex.ov.q6')}>
          <ul data-testid="cex-limits">
            <li>{t('cex.lim.public')}</li>
            <li>{t('cex.lim.inactive', { n: num(f.inactive) })}</li>
            <li>{t('cex.lim.claims', { n: num(f.claims) })}</li>
            <li>{t('cex.lim.protocols', { n: num(f.thresholdCatalog) })}</li>
            <li>{t('cex.lim.accounts')}</li>
            {m.d.blind_spots.map(b => <li key={b.id}><a href={tab('quantum')}>{t('cex.lim.blind')}</a></li>)}
          </ul>
        </Row>
        <Row q={t('cex.ov.q7')}>
          <ul className="bld-related">
            <li><a href={href(lang, 'quantum', '', { type: 'CEX' })}><Icon name="quantum" />{t('page.quantum')}</a><span className="muted">{t('cex.rel.quantum')}</span></li>
            <li><a href={href(lang, 'ethereum', '', { tab: 'concerns', concern: 'proof-of-solvency' })}><Icon name="ethereum" />{t('page.ethereum')}</a><span className="muted">{t('cex.rel.ethereum')}</span></li>
            <li><a href={href(lang, 'builders', '', { tab: 'single' })}><Icon name="builders" />{t('page.builders')}</a><span className="muted">{t('cex.rel.builders')}</span></li>
            <li><a href={href(lang, 'type', 'CEX')}><Icon name="cex" />{category('CEX')}</a><span className="muted">{t('cex.rel.type')}</span></li>
            <li><a href={href(lang, 'articles')}><Icon name="articles" />{t('page.articles')}</a><span className="muted">{t('cex.rel.articles')}</span></li>
          </ul>
        </Row>
      </dl>
    </Panel>
  )
}
