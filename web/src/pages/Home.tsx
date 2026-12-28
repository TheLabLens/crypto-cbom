import { ProjectName } from '../components/ProjectLogo'
import { lazy, Suspense, useMemo, useState } from 'react'
import { Icon } from '../components/Icons'
import { GradeBadge } from '../components/Metrics'
import { Notice, useAsync, useMedia } from '../components/ui'
import { loadArticles, loadIndexed, type Algorithm, type Indexed } from '../data'
import { useT } from '../i18n'
import { homeModel, type HomeModel } from '../lib/home'
import { href } from '../router'
import { SECTIONS } from '../sections'
import './home.css'

const HeroAtlas = lazy(() => import('./HeroAtlas'))

function Overview({ idx }: { idx?: Indexed }) {
  const { lang, num } = useT()
  const zh = lang === 'zh'
  const c = idx?.summary.counts
  const limited = idx && c?.alone_libraries == null
  const libraryLabel = limited
    ? (zh ? '单点依赖库' : 'Single-point libraries')
    : (zh ? '被单独依赖的库' : 'Libraries relied on alone')
  const stats = [
    [zh ? '项目数' : 'Projects', c?.projects, href(lang, 'board')],
    [zh ? '密码学原语' : 'Primitives', c?.primitives, href(lang, 'primitives')],
    [zh ? '开源加密库' : 'Open-source libraries', c?.libraries, href(lang, 'libraries')],
    [libraryLabel, c?.alone_libraries ?? idx?.summary.single_points.length, href(lang, 'builders', '', { tab: 'single' })],
  ] as const
  return <header className="home-overview">
    <div>
      <h1>{zh ? 'Web3 开源密码学清单与风险监测' : 'Web3 open-source cryptography and risk monitor'}</h1>
    </div>
    <div className="home-stats">
      {stats.map(([label, value, url], i) => <a key={url} href={url}
        title={i === 3 ? (zh ? '至少有一个项目的某项关键功能只由这个库实现。' : 'At least one project relies on the library alone for a critical function.') : undefined}>
        <strong className="num">{i === 3 && limited && <small>Top </small>}{num(value)}</strong><span>{label}</span>
      </a>)}
    </div>
  </header>
}

/** Keep the latest article accessible even when the role list is collapsed. */
function AudienceBar({ idx }: { idx?: Indexed }) {
  const { t, lang, num } = useT()
  const compact = useMedia('(max-width: 959px)')
  const [open, setOpen] = useState(false)
  const articles = useAsync(loadArticles, [])
  const latest = articles.data?.[0]
  return <nav className="home-audiences" aria-label={t('nav.audiences')}>
    {compact && <button type="button" aria-expanded={open} aria-controls="home-roles" onClick={() => setOpen(!open)}>
      {t('nav.audiences')} <span aria-hidden="true">{open ? '−' : '+'}</span>
    </button>}
    <ol id="home-roles" hidden={compact && !open}>
      {SECTIONS.map(s => {
        const fact = idx && s.fact(idx.summary)
        return <li key={s.id}>
          <a href={href(lang, s.page)} data-testid={`home-sec-${s.id}`}>
            <span className="home-aud-title"><Icon name={s.page} />{t(`sec.${s.id}.title`)}</span>
            {fact && <span className="home-aud-fact num">{t(`sec.${s.id}.fact`, Object.fromEntries(Object.entries(fact).map(([k, v]) => [k, num(v)])))}</span>}
          </a>
        </li>
      })}
      <li className="home-aud-hub">
        <a href={href(lang, 'for')}><span className="home-aud-title"><Icon name="for" />{t('nav.for')}</span></a>
      </li>
    </ol>
    <div className="home-aud-articles">
      <a href={latest ? href(lang, 'articles', latest.slug) : href(lang, 'articles')} data-testid="home-articles">
        <span className="home-aud-title"><Icon name="articles" />{t('page.articles')}</span>
        {latest && <span className="home-aud-q">{latest.title[lang]}</span>}
        {latest && <span className="home-aud-fact">{t('sec.articles.latest', { date: latest.date })}</span>}
      </a>
    </div>
  </nav>
}
export function PrimitiveLinks({ items }: { items: Algorithm[] }) {
  const { lang } = useT()
  return <div className="home-primitives">
    {items.map(a => <a key={a.id} href={href(lang, 'primitive', a.id)} title={a.name}>{a.id}</a>)}
  </div>
}

function RiskSummary({ model, math = false }: { model: HomeModel; math?: boolean }) {
  const { lang, num, pct } = useT()
  const compact = useMedia('(max-width: 700px)')
  const zh = lang === 'zh'
  const page = math ? 'ai-math' : 'quantum'
  const total = math ? model.total : model.open
  const count = math ? model.math.length : model.exposure.length
  const share = pct(total ? count / total : 0)
  const title = math ? (zh ? 'AI 数学风险（前沿关注）' : 'AI math risk (research watch)')
    : (zh ? '量子风险（Shor 威胁）' : 'Quantum risk (Shor’s algorithm)')
  const label = math ? (zh ? '涉及项目' : 'Projects in scope') : (zh ? '受影响的开源项目' : 'Exposed open-source projects')
  return <article className={`home-risk home-${page}`}>
    <header>
      <h2><Icon name={page} />{title}</h2>
      <a href={href(lang, page)}>{zh ? '查看分析' : 'Analysis'} →</a>
    </header>
    <div className="home-measure">
      <strong className="num">{num(count)}</strong><span className="num">/ {num(total)}</span>
      <span>{label}</span>
      <b className="num">{share}</b>
    </div>
    <div className="home-meter" role="meter" aria-label={label} aria-valuenow={count} aria-valuemax={total || 1} aria-valuemin={0}>
      <i style={{ width: share }} />
    </div>
    <p>{math
      ? (zh ? `${model.watched.length} 个关注原语中，${model.sensitive} 个参数敏感，${model.exploratory} 个处于探索观察期。`
        : `${model.watched.length} watched primitives · ${model.sensitive} parameter-sensitive · ${model.exploratory} exploratory`)
      : (zh ? '统计不含交易所和托管机构。'
        : 'Excludes exchanges and custodians.')}</p>
    {!compact && <PrimitiveLinks items={math ? model.watched.slice(0, 4) : model.shor} />}
  </article>
}

function RiskRanking({ model, math = false }: { model: HomeModel; math?: boolean }) {
  const { lang, num, category } = useT()
  const compact = useMedia('(max-width: 700px)')
  const zh = lang === 'zh'
  const [pq, setPq] = useState(false)
  const top = (math ? model.math : pq ? model.pioneers : model.exposure).slice(0, 5)
  return <article className={`home-rank ${math ? 'home-ai-math' : 'home-quantum'}`}>
    <div className="home-ranking-head">
      <h2>{math ? (zh ? '数学关注' : 'Math watch') : (zh ? '量子风险' : 'Quantum risk')} · Top 5</h2>
      {math ? <span>{zh ? '命中关注原语最多' : 'Most watched primitives'}</span> :
        <div className="home-switch">
          {[zh ? '暴露面最高' : 'Most exposed', zh ? '含抗量子代码' : 'With PQC'].map((name, i) =>
            <button key={name} aria-pressed={pq === Boolean(i)} onClick={() => setPq(Boolean(i))}>{name}</button>)}
        </div>}
      <span>{math ? (zh ? '命中原语' : 'Matches') : (zh ? '暴露原语数' : 'Exposed')}</span>
    </div>
    {top.map(({ p, grade, score, math: hits, pq: safe }, i) =>
      <a className="home-row" key={p.id} href={href(lang, 'project', p.id)}>
        <span className="num">{i + 1}</span>
        <strong><ProjectName id={p.id} name={p.name} size={16} /></strong>
        <span className="home-category" title={category(p.category)}>{['L1', 'L2', 'ZK'].includes(p.category) ? p.category : category(p.category)}</span>
        <GradeBadge grade={grade} />
        {math ? <span className="home-match" title={hits.map(a => a.name).join(', ')}>
          <span className="ellipsis">{hits[0].id.replace('-pairing', '').toUpperCase()}</span>{hits.length > 1 && <b>+{hits.length - 1}</b>}
        </span> : <span className="home-surface num">{pq && <small>PQ {safe.length} ·</small>}{num(score?.qSurface)}</span>}
      </a>)}
    {compact && <PrimitiveLinks items={math ? model.watched.slice(0, 4) : model.shor} />}
    {!top.length && <p>{zh ? '暂无匹配项目' : 'No matching projects'}</p>}
  </article>
}

function TrackBar({ tracks }: Pick<HomeModel, 'tracks'>) {
  const { t, lang, num } = useT()
  const compact = useMedia('(max-width: 700px)')
  const [expanded, setExpanded] = useState<string[]>([])
  return <nav className="home-tracks" aria-label={lang === 'zh' ? '赛道快捷入口' : 'Browse by sector'}>
    {tracks.map(({ page, count, grades, picks }) => {
      const dist = grades.map(g => `${g.grade} ${g.count}`).join(' · ')
      const open = expanded.includes(page)
      return <article key={page}>
        <a className="home-track-head" href={href(lang, page)}>
          <Icon name={page} />{t(`page.${page}`)}{page === 'chains' && ' (L1/L2)'}
          <span className="num">{num(count)}</span><span>→</span>
        </a>
        <div className="home-meter" role="img" aria-label={dist} title={dist}>
          {grades.map(({ grade, count: n }) => n > 0 && <i key={grade} style={{ flex: n, background: `var(--grade-${grade})` }} />)}
        </div>
        {compact && <button type="button" aria-controls={`picks-${page}`} aria-expanded={open}
          aria-label={`${t(`page.${page}`)} · ${t('bd.samples')}`}
          onClick={() => setExpanded(open ? expanded.filter(key => key !== page) : [...expanded, page])}>{open ? '−' : '+'}</button>}
        <div className="home-picks" id={`picks-${page}`} hidden={compact && !open}>{picks.map(p =>
          <a key={p.id} href={href(lang, 'project', p.id)}><ProjectName id={p.id} name={p.name} size={16} /></a>)}</div>
      </article>
    })}
  </nav>
}

export function Home() {
  const { data, error } = useAsync(loadIndexed, [])
  const { t } = useT()
  const narrow = useMedia('(max-width: 959px)')
  const model = useMemo(() => data && homeModel(data), [data])
  const risks = model && <div className="home-risks">
    <RiskSummary model={model} />
    <RiskSummary model={model} math />
  </div>
  const loading = <div className="home-map home-skeleton" role="status" aria-label={t('common.loading')} />
  return <div className="page wide home">
    <Overview idx={data} />
    <AudienceBar idx={data} />
    {error ? <Notice>{t('common.error')} · {error.message}</Notice> :
      <section className="home-hero" aria-label={t('page.atlas')}>
        {narrow && risks}
        <Suspense fallback={loading}>{data ? <HeroAtlas idx={data} fallback={loading} /> : loading}</Suspense>
        {!narrow && risks}
      </section>}
    {model && <>
      <section className="home-rankings">
        <RiskRanking model={model} />
        <RiskRanking model={model} math />
      </section>
      <TrackBar tracks={model.tracks} />
    </>}
  </div>
}
