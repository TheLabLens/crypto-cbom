// Funders (v6 design-5 §8.3): which libraries and research directions are worth funding or attention, ranked by
// the risk points the scoring model already computes. Not investment advice; data gaps are stated, not filled.
import * as Tabs from '@radix-ui/react-tabs'
import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../components/Icons'
import { RelatedArticles } from '../components/RelatedArticles'
import { droppedText, useValidatedQuery } from '../components/useFilters'
import { Loading, Notice, PageHead, useAsync } from '../components/ui'
import { loadFunders, loadIndexed, loadLibs, reload, type Library } from '../data'
import { useT } from '../i18n'
import type { Allowed } from '../lib/filters'
import { checkFunders, missingProjects } from '../lib/funders'
import { href, navigate } from '../router'
import { Direction } from './funders/Direction'
import { Libraries } from './funders/Libraries'
import { Method } from './funders/Method'
import { Overview } from './funders/Overview'
import { Research } from './funders/Research'
import { buildModel } from './funders/shared'
import './builders.css'
import './ethereum.css'
import './funders.css'

const TABS = ['overview', 'libraries', 'research', 'method'] as const
type Tab = (typeof TABS)[number]
let warned = false

export default function FundersPage() {
  const { t, lang } = useT()
  const [attempt, setAttempt] = useState(0)
  const main = useAsync(() => Promise.all([loadIndexed(), attempt ? reload<unknown>('funders.json') : loadFunders(),
    // libs.json only names libraries; the page renders without it.
    (attempt ? reload<Library[]>('libs.json') : loadLibs()).catch(() => null)]), [attempt])
  const built = useMemo(() => {
    if (!main.data) return null
    try {
      const [idx, d, libs] = main.data
      return { m: buildModel(idx, checkFunders(d), libs) }
    } catch (error) {
      return { error: error as Error }
    }
  }, [main.data])
  const m = built && 'm' in built ? built.m : undefined
  useEffect(() => {
    const n = m ? missingProjects(m.d, m.idx) : 0
    if (n > 0 && !warned) { warned = true; console.warn(`funders.json: ${n} projects missing from summary.json`) }
  }, [m])
  const allowed = useMemo<Allowed | null>(() => m ? { tab: new Set(TABS), direction: new Set(m.d.directions.map(d => d.id)) } : null, [m])
  const { query, dropped } = useValidatedQuery('funders', '', allowed)
  const error = main.error ?? (built && 'error' in built ? built.error : undefined)
  const direction = query.get('direction')
  const tab = (TABS as readonly string[]).includes(query.get('tab') ?? '') ? query.get('tab') as Tab : direction ? 'research' : 'overview'
  const head = <PageHead kicker={t('nav.audiences')} title={<><Icon name="funders" />{t('page.funders')}</>} lede={<>{t('fund.notAdvice')} {t('fund.lede')}</>} />
  if (error) {
    return <div className="page wide builders ethereum funders">{head}
      <Notice>{t('common.error')} · {/unsupported version/.test(error.message) ? t('fund.version') : error.message}{' '}
        <button type="button" className="btn" onClick={() => setAttempt(a => a + 1)}>{t('bld.retry')}</button></Notice>
    </div>
  }
  if (!m) return <Loading />
  const go = (v: string) => navigate(href(lang, 'funders', '', v === 'overview' ? undefined : { tab: v }))
  return (
    <div className="page wide builders ethereum funders">
      {head}
      <RelatedArticles refs={['funders']} />
      {dropped.length > 0 && <Notice>{t('filter.ignored', { list: droppedText(dropped, lang === 'zh' ? '、' : ', ') })}</Notice>}
      <Tabs.Root value={tab} onValueChange={go}>
        <Tabs.List className="k-tab-list bld-tabs" aria-label={t('page.funders')}>
          {TABS.map(key => <Tabs.Trigger key={key} value={key} className="k-tab">{t(`fund.tab.${key}`)}</Tabs.Trigger>)}
        </Tabs.List>
        <Tabs.Content value="overview">{tab === 'overview' && <Overview m={m} />}</Tabs.Content>
        <Tabs.Content value="libraries">{tab === 'libraries' && <Libraries m={m} />}</Tabs.Content>
        <Tabs.Content value="research">{tab === 'research' && <>
          {direction && <Direction m={m} id={direction} />}
          <Research m={m} />
        </>}</Tabs.Content>
        <Tabs.Content value="method">{tab === 'method' && <Method m={m} />}</Tabs.Content>
      </Tabs.Root>
    </div>
  )
}
