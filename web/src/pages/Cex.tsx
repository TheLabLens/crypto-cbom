// Exchanges & custody (v6 design-4 §8.3): overview, API keys and schemes, threshold signing, proofs of reserves,
// quantum migration. Only data we have already scanned; the coverage limits are stated with every table.
import * as Tabs from '@radix-ui/react-tabs'
import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../components/Icons'
import { RelatedArticles } from '../components/RelatedArticles'
import { droppedText, useValidatedQuery } from '../components/useFilters'
import { Loading, Notice, PageHead, useAsync } from '../components/ui'
import { loadCex, loadIndexed, loadLibs, reload, type Library } from '../data'
import { useT } from '../i18n'
import { missingMembers } from '../lib/cex'
import type { Allowed } from '../lib/filters'
import { href, navigate } from '../router'
import { Keys } from './cex/Keys'
import { buildModel } from './cex/model'
import { Overview } from './cex/Overview'
import { Quantum } from './cex/Quantum'
import { Reserves } from './cex/Reserves'
import { Threshold } from './cex/Threshold'
import './builders.css'
import './ethereum.css'
import './cex.css'

const TABS = ['overview', 'keys', 'threshold', 'reserves', 'quantum'] as const
type Tab = (typeof TABS)[number]
const ALLOWED: Allowed = { tab: new Set(TABS) }
let warned = false

export default function CexPage() {
  const { t, lang } = useT()
  const [attempt, setAttempt] = useState(0)
  const main = useAsync(() => Promise.all([loadIndexed(), attempt ? reload<unknown>('cex.json') : loadCex(),
    // libs.json only names libraries; the page renders without it.
    (attempt ? reload<Library[]>('libs.json') : loadLibs()).catch(() => null)]), [attempt])
  const built = useMemo(() => {
    if (!main.data) return null
    try {
      const [idx, d, libs] = main.data
      return { m: buildModel(idx, d, libs) }
    } catch (error) {
      return { error: error as Error }
    }
  }, [main.data])
  const m = built && 'm' in built ? built.m : undefined
  useEffect(() => {
    const n = m ? missingMembers(m.rows) : 0
    if (n > 0 && !warned) { warned = true; console.warn(`cex.json: ${n} members missing from summary.json`) }
  }, [m])
  const { query, dropped } = useValidatedQuery('cex', '', ALLOWED)
  const error = main.error ?? (built && 'error' in built ? built.error : undefined)
  const tab = (TABS as readonly string[]).includes(query.get('tab') ?? '') ? query.get('tab') as Tab : 'overview'
  const head = <PageHead kicker={t('nav.audiences')} title={<><Icon name="cex" />{t('page.cex')}</>} lede={t('cex.lede')} />
  if (error) {
    return <div className="page wide builders ethereum cex">{head}
      <Notice>{t('common.error')} · {/unsupported version/.test(error.message) ? t('cex.version') : error.message}{' '}
        <button type="button" className="btn" onClick={() => setAttempt(a => a + 1)}>{t('bld.retry')}</button></Notice>
    </div>
  }
  if (!m) return <Loading />
  const go = (v: string) => navigate(href(lang, 'cex', '', v === 'overview' ? undefined : { tab: v }))
  return (
    <div className="page wide builders ethereum cex">
      {head}
      <RelatedArticles refs={['cex']} />
      {dropped.length > 0 && <Notice>{t('filter.ignored', { list: droppedText(dropped, lang === 'zh' ? '、' : ', ') })}</Notice>}
      <Tabs.Root value={tab} onValueChange={go}>
        <Tabs.List className="k-tab-list bld-tabs" aria-label={t('page.cex')}>
          {TABS.map(key => <Tabs.Trigger key={key} value={key} className="k-tab">{t(`cex.tab.${key}`)}</Tabs.Trigger>)}
        </Tabs.List>
        <Tabs.Content value="overview">{tab === 'overview' && <Overview m={m} />}</Tabs.Content>
        <Tabs.Content value="keys">{tab === 'keys' && <Keys m={m} />}</Tabs.Content>
        <Tabs.Content value="threshold">{tab === 'threshold' && <Threshold m={m} />}</Tabs.Content>
        <Tabs.Content value="reserves">{tab === 'reserves' && <Reserves m={m} />}</Tabs.Content>
        <Tabs.Content value="quantum">{tab === 'quantum' && <Quantum m={m} />}</Tabs.Content>
      </Tabs.Root>
    </div>
  )
}
