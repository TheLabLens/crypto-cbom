import { useMemo } from 'react'
import { Icon } from '../../components/Icons'
import { Panel } from '../../components/Panel'
import { Tip } from '../../components/kit'
import { Term } from '../../components/Term'
import { useMedia } from '../../components/ui'
import { MiniBar } from '../../components/viz'
import { GRADES } from '../../data'
import { useT } from '../../i18n'
import { pkgName } from '../../lib/deps'
import { inSection, latestPost, libConcerns, overviewFacts, scopeSize, sectionGroups, type EthConcern } from '../../lib/ethereum'
import { href, navigate } from '../../router'
import type { Model } from './model'
import { AlgoLinks, EthTable, LibLink, Row, useTouch } from './table'

export function GradeBar({ grades, total }: { grades: Record<string, number>; total: number }) {
  const { t } = useT()
  const text = GRADES.map(g => `${g} ${grades[g]}`).join(' · ')
  if (!total) return <span className="faint">{t('bld.ungraded')}</span>
  return <span className="eth-gradebar" role="img" aria-label={text} title={text}>
    {GRADES.map(g => grades[g] > 0 && <i key={g} style={{ flex: grades[g], background: `var(--grade-${g})` }} />)}
  </span>
}

export function Overview({ m }: { m: Model }) {
  const { t, lang, num, pct } = useT()
  const phone = useMedia('(max-width: 859px)')
  const touch = useTouch()
  const { eth } = m
  const facts = overviewFacts(eth)
  const groups = sectionGroups(eth)
  const recent = useMemo(() => eth.concerns.filter(c => inSection(eth, c))
    .sort((a, b) => latestPost(eth, b).localeCompare(latestPost(eth, a)) || a.id.localeCompare(b.id)).slice(0, 8), [eth])
  const multi = useMemo(() => libConcerns(eth).filter(r => r.concerns.length > 1).map(r => ({
    ...r, section: (m.libById.get(r.lib)?.projects ?? []).filter(p => m.groupOf.has(p) && m.group.get(m.groupOf.get(p)!)?.section).length,
  })), [eth, m])
  const groupHref = (id: string) => href(lang, 'ethereum', '', { tab: 'groups', group: id })
  const concernHref = (id: string) => href(lang, 'ethereum', '', { tab: 'concerns', concern: id })
  const short = (id: string) => m.group.get(id)?.short[lang] ?? id
  const top = multi[0]
  return (
    <Panel flush className="bld-overview eth-overview">
      <dl className="report-rows">
        <Row q={t('eth.ov.q1')} more={href(lang, 'ethereum', '', { tab: 'groups' })}>
          <p>{t('eth.ov.a1', { members: num(facts.members), groups: num(facts.groups) })}</p>
          <div className="table-scroll"><table className="table bld-mini" data-testid="eth-groups-table">
            <thead><tr><th>{t('eth.col.group')}</th><th className="r">{t('eth.col.members')}</th><th className="r">{t('eth.col.graded')}</th>
              <th>{t('tbl.grade')}</th><th>{t('eth.col.shor')}</th><th>{t('eth.col.topAlone')}</th></tr></thead>
            <tbody>{groups.map(g => {
              const s = m.stats.get(g.id)!
              const [lib, n] = g.alone[0] ?? []
              return <tr key={g.id} className="clickable" onClick={() => navigate(groupHref(g.id))}>
                <td><a href={groupHref(g.id)} onClick={e => e.stopPropagation()}>{g.title[lang]}</a></td>
                <td className="r num">{num(s.members)}</td><td className="r num">{num(s.graded)}</td>
                <td><GradeBar grades={s.grades} total={s.graded} /></td>
                <td><MiniBar value={s.shor} max={s.members} color="var(--q-shor)" width={56} format={v => pct(s.members ? v / s.members : 0)} /></td>
                <td>{lib ? <><LibLink id={lib} eco={false} /> <span className="muted num">{num(n)}</span></> : <span className="faint">—</span>}</td>
              </tr>
            })}</tbody>
          </table></div>
          <p className="muted small">{t('eth.ov.n1')} <Term id="single-point" /></p>
        </Row>
        <Row q={t('eth.ov.q2')} more={href(lang, 'ethereum', '', { tab: 'concerns' })}>
          <p>{t('eth.ov.a2', { reviewed: num(facts.reviewed), from: facts.from, to: facts.to, cited: num(facts.cited),
            concerns: num(facts.concerns), open: num(facts.open) })}</p>
          <EthTable<EthConcern> testid="eth-recent" rows={recent} rowKey={c => c.id} maxHeight={8 * 44 + 48} minWidth={760}
            onRow={c => navigate(concernHref(c.id))}
            columns={[
              { key: 'title', header: t('eth.col.concern'), width: 'minmax(260px, 2fr)', render: c => <span className="ellipsis cell-strong" title={c.title[lang]}>{c.title[lang]}</span> },
              { key: 'date', header: t('eth.col.latest'), width: '110px', render: c => <span className="mono muted">{latestPost(eth, c)}</span> },
              { key: 'algos', header: t('tbl.primitives'), width: 'minmax(200px, 1.2fr)', render: c => <AlgoLinks m={m} algos={c.algos} n={2} /> },
              touch<EthConcern>(c => c.projects.length, c => scopeSize(eth, c)),
            ]} />
        </Row>
        {top && <Row q={t('eth.ov.q3')}>
          <p>{t('eth.ov.a3', { lib: pkgName(top.lib), n: num(top.concerns.length), users: num(top.section) })}</p>
          <div className="table-scroll"><table className="table bld-mini" data-testid="eth-multi-libs">
            <thead><tr><th>{t('kind.library')}</th><th>{t('eth.col.concerns')}</th><th className="r">{t('eth.col.sectionUsers')}</th><th className="r">{t('eth.col.aloneMax')}</th></tr></thead>
            <tbody>{multi.slice(0, 8).map(r => <tr key={r.lib}>
              <td><LibLink id={r.lib} /></td>
              <td><div className="eth-concern-list"><span className="num cell-strong">{num(r.concerns.length)}</span>
                {r.concerns.slice(0, 2).map(id => <a key={id} href={concernHref(id)} title={m.concern.get(id)?.title[lang]}>{m.concern.get(id)?.title[lang]}</a>)}
                {r.concerns.length > 2 && <span className="faint">+{r.concerns.length - 2}</span>}</div></td>
              <td className="r num">{num(r.section)}</td><td className="r num">{r.alone ? num(r.alone) : '—'}</td>
            </tr>)}</tbody>
          </table></div>
        </Row>}
        <Row q={t('eth.ov.q4')}>
          <p>{t('eth.ov.a4', { lib: pkgName(eth.shared_libs[0]?.[0] ?? ''), n: num(Object.values(eth.shared_libs[0]?.[1] ?? {}).reduce((a, b) => a + b, 0)),
            groups: num(Object.keys(eth.shared_libs[0]?.[1] ?? {}).length) })}</p>
          <div className="table-scroll"><table className="table bld-mini eth-shared" data-testid="eth-shared">
            <thead><tr><th>{t('kind.library')}</th>
              {phone ? <th>{t('eth.col.byGroup')}</th> : groups.map(g => <th key={g.id} className="r"><Tip content={g.title[lang]}><span>{g.short[lang]}</span></Tip></th>)}
              <th className="r">{t('bld.col.alone')}</th></tr></thead>
            <tbody>{eth.shared_libs.map(([lib, per, alone]) => <tr key={lib}>
              <td><LibLink id={lib} /></td>
              {phone ? <td className="eth-per muted">{groups.filter(g => per[g.id]).map(g => `${short(g.id)} ${num(per[g.id])}`).join(' · ')}</td>
                : groups.map(g => <td key={g.id} className="r num">{per[g.id] ? num(per[g.id]) : <span className="faint">—</span>}</td>)}
              <td className="r num">{alone ? num(alone) : '—'}</td>
            </tr>)}</tbody>
          </table></div>
        </Row>
        <Row q={t('eth.ov.q5')}>
          <ul>
            <li>{t('eth.ov.limit.clients')}</li>
            <li>{t('eth.ov.limit.touch')}</li>
            <li>{t('eth.ov.limit.rules', { n: num(facts.outsideStack) })}</li>
            <li><a href={href(lang, 'cex', '', { tab: 'reserves' })}>{t('eth.ov.limit.cex', { n: num(eth.concerns.filter(c => !inSection(eth, c)).length) })}</a></li>
            <li><a href={href(lang, 'ethereum', '', { tab: 'concerns' })}>{t('eth.ov.limit.open', { n: num(facts.open) })}</a></li>
          </ul>
        </Row>
        <Row q={t('eth.ov.q6')}>
          <ul className="bld-related">
            <li><a href={href(lang, 'quantum')}><Icon name="quantum" />{t('page.quantum')}</a><span className="muted">{t('eth.rel.quantum')}</span></li>
            <li><a href={href(lang, 'builders', '', { tab: 'single' })}><Icon name="builders" />{t('page.builders')}</a><span className="muted">{t('eth.rel.builders')}</span></li>
            <li><a href={href(lang, 'ai-math')}><Icon name="ai-math" />{t('page.ai-math')}</a><span className="muted">{t('eth.rel.aimath')}</span></li>
            <li><a href={href(lang, 'chains')}><Icon name="chains" />{t('page.chains')}</a><span className="muted">{t('eth.rel.tracks')}</span></li>
            <li><a href={href(lang, 'primitives')}><Icon name="primitives" />{t('page.primitives')}</a><span className="muted">{t('eth.rel.primitives')}</span></li>
            <li><a href={href(lang, 'articles')}><Icon name="articles" />{t('page.articles')}</a><span className="muted">{t('eth.rel.articles')}</span></li>
          </ul>
        </Row>
      </dl>
    </Panel>
  )
}
