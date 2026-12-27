// Ethereum ecosystem × Vitalik's concerns (v6 design-2 §5): overview, project groups, concerns with quotes.
import * as Tabs from '@radix-ui/react-tabs'
import { RelatedArticles } from '../components/RelatedArticles'
import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../components/Icons'
import { droppedText, useValidatedQuery } from '../components/useFilters'
import { Loading, Notice, PageHead, useAsync } from '../components/ui'
import { loadEthereum, loadIndexed, loadLibs, reload, type Library } from '../data'
import { useT } from '../i18n'
import type { Ethereum } from '../lib/ethereum'
import { sectionGroups } from '../lib/ethereum'
import type { Allowed } from '../lib/filters'
import { href, navigate } from '../router'
import { ConcernDetail } from './ethereum/ConcernDetail'
import { Concerns } from './ethereum/Concerns'
import { Groups } from './ethereum/Groups'
import { buildModel, missingProjects } from './ethereum/model'
import { Overview } from './ethereum/Overview'
import './builders.css'
import './ethereum.css'

const TABS = ['overview', 'groups', 'concerns'] as const
type Tab = (typeof TABS)[number]
let warned = false

export default function EthereumPage() {
  const { t, lang } = useT()
  const [attempt, setAttempt] = useState(0)
  const main = useAsync(() => Promise.all([loadIndexed(), attempt ? reload<Library[]>('libs.json') : loadLibs(),
    attempt ? reload<Ethereum>('ethereum.json') : loadEthereum()]), [attempt])
  const built = useMemo(() => {
    if (!main.data) return null
    try {
      const [idx, libs, eth] = main.data
      return { m: buildModel(idx, eth, libs) }
    } catch (error) {
      return { error: error as Error }
    }
  }, [main.data])
  const m = built && 'm' in built ? built.m : undefined
  useEffect(() => {
    const n = m ? missingProjects(m) : 0
    if (n > 0 && !warned) { warned = true; console.warn(`ethereum.json: ${n} projects missing from summary.json`) }
  }, [m])
  const allowed = useMemo<Allowed | null>(() => m ? {
    tab: new Set(TABS), group: new Set(sectionGroups(m.eth).map(g => g.id)),
    concern: new Set(m.eth.concerns.map(c => c.id)), view: new Set(['concern', 'post']),
  } : null, [m])
  const { query, dropped } = useValidatedQuery('ethereum', '', allowed)
  const error = main.error ?? (built && 'error' in built ? built.error : undefined)
  const concern = query.get('concern')
  const tab = (TABS as readonly string[]).includes(query.get('tab') ?? '') ? query.get('tab') as Tab : concern ? 'concerns' : 'overview'
  const head = <PageHead kicker={t('nav.audiences')} title={<><Icon name="ethereum" />{t('page.ethereum')}</>} lede={t('eth.lede')} />
  if (error) {
    return <div className="page wide builders ethereum">{head}
      <Notice>{t('common.error')} · {/unsupported version/.test(error.message) ? t('eth.version') : error.message}{' '}
        <button type="button" className="btn" onClick={() => setAttempt(a => a + 1)}>{t('bld.retry')}</button></Notice>
    </div>
  }
  if (!m) return <Loading />
  const go = (v: string) => navigate(href(lang, 'ethereum', '', v === 'overview' ? undefined : { tab: v }))
  return (
    <div className="page wide builders ethereum">
      {head}
      <RelatedArticles refs={['ethereum']} />
      {dropped.length > 0 && <Notice>{t('filter.ignored', { list: droppedText(dropped, lang === 'zh' ? '、' : ', ') })}</Notice>}
      <Tabs.Root value={tab} onValueChange={go}>
        <Tabs.List className="k-tab-list bld-tabs" aria-label={t('page.ethereum')}>
          {TABS.map(key => <Tabs.Trigger key={key} value={key} className="k-tab">{t(`eth.tab.${key}`)}</Tabs.Trigger>)}
        </Tabs.List>
        <Tabs.Content value="overview">{tab === 'overview' && <Overview m={m} />}</Tabs.Content>
        <Tabs.Content value="groups">{tab === 'groups' && <Groups m={m} group={query.get('group')} />}</Tabs.Content>
        <Tabs.Content value="concerns">{tab === 'concerns' && (concern
          ? <ConcernDetail m={m} id={concern} />
          : <Concerns m={m} view={query.get('view') === 'post' ? 'post' : 'concern'} />)}</Tabs.Content>
      </Tabs.Root>
    </div>
  )
}
