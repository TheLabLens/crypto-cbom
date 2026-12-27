// Researchers and engineers section (v6 design-1 §4.5): blast radius, single points and dependency chains.
import * as Tabs from '@radix-ui/react-tabs'
import { RelatedArticles } from '../components/RelatedArticles'
import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../components/Icons'
import { droppedText, useValidatedQuery } from '../components/useFilters'
import { Loading, Notice, PageHead, useAsync } from '../components/ui'
import { loadDeps, loadIndexed, loadLibs, loadLibVersions, reload, type Library } from '../data'
import { useT } from '../i18n'
import { indexDeps, type Deps } from '../lib/deps'
import type { Allowed } from '../lib/filters'
import { href, navigate } from '../router'
import { Chains } from './builders/Chains'
import { Impact } from './builders/Impact'
import type { Model } from './builders/model'
import { Overview } from './builders/Overview'
import { Single } from './builders/Single'
import './builders.css'

const TABS = ['overview', 'impact', 'single', 'chains'] as const
type Tab = (typeof TABS)[number]
let warned = false

export default function BuildersPage() {
  const { t, lang } = useT()
  const [attempt, setAttempt] = useState(0)
  const main = useAsync(() => Promise.all([loadIndexed(), attempt ? reload<Library[]>('libs.json') : loadLibs(),
    attempt ? reload<Deps>('deps.json') : loadDeps()]), [attempt])
  const versions = useAsync(loadLibVersions, [])
  const built = useMemo(() => {
    if (!main.data) return null
    const [idx, libs, deps] = main.data
    try {
      const ix = indexDeps(deps)
      const libById = new Map(libs.map(l => [l.id, l]))
      return { m: { idx, libById, ix, isCrypto: (id: string) => libById.has(id), versionsFailed: false } as Model }
    } catch (error) {
      return { error: error as Error }
    }
  }, [main.data])
  const m = built && 'm' in built ? built.m : undefined
  useEffect(() => {
    if (m && m.ix.skipped > 0 && !warned) { warned = true; console.warn(`deps.json: skipped ${m.ix.skipped} rows`) }
  }, [m])
  const allowed = useMemo<Allowed | null>(() => m ? {
    tab: new Set(TABS), lib: new Set(m.libById.keys()), project: new Set(m.idx.summary.projects.map(p => p.id)),
  } : null, [m])
  const { query, dropped } = useValidatedQuery('builders', '', allowed)
  const model = useMemo<Model | undefined>(() => m && { ...m, versions: versions.data, versionsFailed: !!versions.error },
    [m, versions.data, versions.error])
  const error = main.error ?? (built && 'error' in built ? built.error : undefined)
  const tab = (TABS as readonly string[]).includes(query.get('tab') ?? '') ? query.get('tab') as Tab : 'overview'
  const head = <PageHead kicker={t('nav.audiences')} title={<><Icon name="builders" />{t('page.builders')}</>} lede={t('bld.lede')} />
  if (error) {
    return <div className="page wide builders">{head}
      <Notice>{t('common.error')} · {/unsupported version/.test(error.message) ? t('bld.version') : error.message}{' '}
        <button type="button" className="btn" onClick={() => setAttempt(a => a + 1)}>{t('bld.retry')}</button></Notice>
    </div>
  }
  if (!model) return <Loading />
  const go = (v: string) => navigate(href(lang, 'builders', '', v === 'overview' ? undefined : { tab: v }))
  return (
    <div className="page wide builders">
      {head}
      <RelatedArticles refs={['builders']} />
      {dropped.length > 0 && <Notice>{t('filter.ignored', { list: droppedText(dropped, lang === 'zh' ? '、' : ', ') })}</Notice>}
      <Tabs.Root value={tab} onValueChange={go}>
        <Tabs.List className="k-tab-list bld-tabs" aria-label={t('page.builders')}>
          {TABS.map(key => <Tabs.Trigger key={key} value={key} className="k-tab">{t(`bld.tab.${key}`)}</Tabs.Trigger>)}
        </Tabs.List>
        <Tabs.Content value="overview">{tab === 'overview' && <Overview m={model} />}</Tabs.Content>
        <Tabs.Content value="impact">{tab === 'impact' && <Impact m={model} lib={query.get('lib')} />}</Tabs.Content>
        <Tabs.Content value="single">{tab === 'single' && <Single m={model} />}</Tabs.Content>
        <Tabs.Content value="chains">{tab === 'chains' && <Chains m={model} project={query.get('project')} />}</Tabs.Content>
      </Tabs.Root>
    </div>
  )
}
