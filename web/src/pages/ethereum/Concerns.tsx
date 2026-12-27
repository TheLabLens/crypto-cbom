import { useMemo, useState } from 'react'
import type { SortState } from '../../components/DataTable'
import { Segmented, Tip } from '../../components/kit'
import { useStore } from '../../store'
import { useT } from '../../i18n'
import { concernPosts, concernScope, concernsByPost, inSection, latestPost, scopeSize, type EthConcern } from '../../lib/ethereum'
import { href, navigate } from '../../router'
import type { Model } from './model'
import { AlgoLinks, EthTable, useTouch } from './table'

export function MatchBadge({ match }: { match: EthConcern['match'] }) {
  const { t } = useT()
  return <Tip content={<span className="eth-tip">{t(`eth.match.${match}.d`)}</span>}>
    <span className={`chip eth-match eth-match-${match}`} tabIndex={0}>{t(`eth.match.${match}`)}</span>
  </Tip>
}

export function Concerns({ m, view }: { m: Model; view: 'concern' | 'post' }) {
  const { t, lang, num } = useT()
  const setView = (v: 'concern' | 'post') => navigate(href(lang, 'ethereum', '', v === 'concern' ? { tab: 'concerns' } : { tab: 'concerns', view: v }), true)
  return <>
    <p className="bld-lede">{t('eth.concerns.lede', { n: num(m.eth.concerns.length), posts: num(m.eth.posts.length) })}</p>
    <div className="toolbar-row">
      <Segmented label={t('eth.view')} value={view} onChange={setView}
        options={[{ value: 'concern', label: t('eth.view.concern') }, { value: 'post', label: t('eth.view.post') }]} />
    </div>
    {view === 'concern' ? <ByConcern m={m} /> : <ByPost m={m} />}
    <OpenQuestions m={m} />
  </>
}

function ByConcern({ m }: { m: Model }) {
  const { t, lang } = useT()
  const mode = useStore(s => s.mode)
  const touch = useTouch()
  const [sort, setSort] = useState<SortState>({ key: 'date', desc: true })
  const { eth } = m
  const short = (g: string) => m.group.get(g)?.short[lang] ?? g
  return <EthTable<EthConcern> testid="eth-concerns" rows={eth.concerns} rowKey={c => c.id} sort={sort} onSort={setSort}
    rowHeight={mode === 'expert' ? 58 : 48} maxHeight={900} minWidth={1080}
    onRow={c => navigate(href(lang, 'ethereum', '', { tab: 'concerns', concern: c.id }))}
    columns={[
      { key: 'title', header: t('eth.col.concern'), width: 'minmax(280px, 2fr)', sort: c => c.title[lang],
        render: c => <div title={c.title[lang]}><span className="ellipsis cell-strong">{c.title[lang]}</span>
          {mode === 'expert' && <span className="cat-sub mono ellipsis">{c.id}</span>}</div> },
      { key: 'date', header: t('eth.col.posts'), width: '150px', sort: c => latestPost(eth, c),
        render: c => <span className="mono muted ellipsis" title={concernPosts(eth, c).map(p => p.title).join('\n')}>
          {concernPosts(eth, c).map(p => p.date.slice(0, 7)).join(' · ')}</span> },
      { key: 'algos', header: t('tbl.primitives'), width: 'minmax(190px, 1.2fr)', sort: c => c.algos.length, render: c => <AlgoLinks m={m} algos={c.algos} n={2} /> },
      { key: 'groups', header: t('eth.col.groups'), width: '150px', sort: c => concernScope(eth, c).length,
        render: c => <span className="muted ellipsis">{!inSection(eth, c) ? t('eth.cexSection')
          : c.groups.length ? c.groups.map(short).join(' · ') : t('eth.allGroups')}</span> },
      { key: 'match', header: t('eth.col.match'), width: '110px', sort: c => c.match, render: c => <MatchBadge match={c.match} /> },
      touch<EthConcern>(c => c.projects.length, c => scopeSize(eth, c)),
    ]} />
}

function ByPost({ m }: { m: Model }) {
  const { t, lang } = useT()
  const rows = useMemo(() => concernsByPost(m.eth), [m])
  return <div className="table-scroll"><table className="table bld-mini eth-posts" data-testid="eth-posts">
    <thead><tr><th>{t('eth.col.date')}</th><th>{t('eth.col.post')}</th><th>{t('eth.col.citedFor')}</th></tr></thead>
    <tbody>{rows.map(({ post, concerns, questions }) => <tr key={post.id}>
      <td className="mono muted">{post.date}</td>
      <td><a href={post.url} target="_blank" rel="noopener noreferrer" lang="en">{post.title} ↗</a></td>
      <td className="eth-cited">
        {concerns.map(id => <a key={id} href={href(lang, 'ethereum', '', { tab: 'concerns', concern: id })}>{m.concern.get(id)?.title[lang]}</a>)}
        {questions.map(id => <button key={id} type="button" className="eth-qbtn" onClick={() => document.getElementById('eth-open')?.scrollIntoView({ block: 'start' })}>
          {t('eth.openShort')}: {m.eth.open_questions.find(q => q.id === id)?.title[lang]}</button>)}
      </td>
    </tr>)}</tbody>
  </table></div>
}

function OpenQuestions({ m }: { m: Model }) {
  const { t, lang } = useT()
  return <section className="eth-sub" id="eth-open">
    <h3 className="sub-h">{t('eth.open')}</h3>
    <p className="muted">{t('eth.open.lede')}</p>
    <div className="table-scroll"><table className="table bld-mini eth-open" data-testid="eth-open">
      <thead><tr><th>{t('eth.col.question')}</th><th>{t('eth.col.post')}</th><th>{t('eth.col.passage')}</th></tr></thead>
      <tbody>{m.eth.open_questions.map(q => {
        const post = m.post.get(q.post)
        return <tr key={q.id}>
          <td className="cell-strong">{q.title[lang]}</td>
          <td>{post && <><a href={post.url} target="_blank" rel="noopener noreferrer" lang="en">{post.title} ↗</a><br /><span className="mono muted small">{post.date}</span></>}</td>
          <td><blockquote className="eth-inline-quote" lang="en" cite={post?.url}>{q.text}</blockquote></td>
        </tr>
      })}</tbody>
    </table></div>
  </section>
}
