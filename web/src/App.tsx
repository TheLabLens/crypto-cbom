import { lazy, Suspense, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { GccEmblem } from './components/GccLogo'
import { Sidebar } from './components/Sidebar'
import { TopBar } from './components/Header'
import { TipProvider } from './components/kit'
import { SearchPalette } from './components/Search'
import { loadSummary } from './data'
import { Loading, useAsync, useMedia } from './components/ui'
import { useT } from './i18n'
import { href, navigate, useRoute } from './router'
import { useStore } from './store'
import { GROUPS } from './nav'
import { Home } from './pages/Home'
import type { PageId } from './routes'

const pages = {
  chains: lazy(() => import('./pages/Chains')),
  wallets: lazy(() => import('./pages/Wallets')),
  bridges: lazy(() => import('./pages/Bridges')),
  defi: lazy(() => import('./pages/DeFi')),
  zk: lazy(() => import('./pages/Zk')),
  board: lazy(() => import('./pages/Board')),
  applications: lazy(() => import('./pages/Applications')),
  atlas: lazy(() => import('./pages/Atlas')),
  matrix: lazy(() => import('./pages/Matrix')),
  flow: lazy(() => import('./pages/Flow')),
  projects: lazy(() => import('./pages/Projects')),
  project: lazy(() => import('./pages/Project')),
  primitives: lazy(() => import('./pages/Primitives')),
  primitive: lazy(() => import('./pages/Primitive')),
  libraries: lazy(() => import('./pages/Libraries')),
  library: lazy(() => import('./pages/Library')),
  directory: lazy(() => import('./pages/Directory')),
  type: lazy(() => import('./pages/Type')),
  scores: lazy(() => import('./pages/Scores')),
  'single-points': lazy(() => import('./pages/SinglePoints')),
  contribute: lazy(() => import('./pages/Contribute')),
  'ai-math': lazy(() => import('./pages/AiMath')),
  quantum: lazy(() => import('./pages/Quantum')),
  lenses: lazy(() => import('./pages/Lenses')),
  lens: lazy(() => import('./pages/Lens')),
  onchain: lazy(() => import('./pages/Onchain')),
  method: lazy(() => import('./pages/Method')),
  data: lazy(() => import('./pages/Data')),
  for: lazy(() => import('./pages/Paths')),
  builders: lazy(() => import('./pages/Builders')),
  ethereum: lazy(() => import('./pages/Ethereum')),
  cex: lazy(() => import('./pages/Cex')),
  funders: lazy(() => import('./pages/Funders')),
  articles: lazy(() => import('./pages/Articles')),
  compare: lazy(() => import('./pages/Compare')),
} satisfies Record<PageId, React.LazyExoticComponent<(p: { id: string }) => React.ReactNode>> as Partial<Record<string, React.LazyExoticComponent<(p: { id: string }) => React.ReactNode>>>

const TOOLS = new Set<string>(GROUPS.flatMap(group => group.key === 'nav.tools' ? group.pages.map(p => p.page) : []))
const FULL_BLEED = new Set(['atlas', 'matrix'])

export function App() {
  const route = useRoute()
  const { lang, setLang, searchOpen } = useStore()
  const desktop = useMedia('(min-width: 960px)')
  const [drawer, setDrawer] = useState(false)
  const { data } = useAsync(loadSummary, [])
  const project = route.page === 'project' ? data?.projects.find(p => p.id === route.id) : undefined
  useEffect(() => { setDrawer(false) }, [desktop, route.page, route.id, searchOpen])
  const { t } = useT()

  useEffect(() => {
    if (!/^#\/(zh|en)\b/.test(location.hash)) {
      navigate(href(lang, route.page, route.id, route.query.size ? Object.fromEntries(route.query) : undefined), true)
    } else if (route.lang !== lang) setLang(route.lang)
  }, [route, lang, setLang])
  const methodTab = route.page === 'method' ? route.query.get('tab') : null
  useEffect(() => { window.scrollTo({ top: 0 }) }, [route.page, route.id, methodTab])
  useEffect(() => { document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en' }, [lang])
  useEffect(() => {
    const titleKey = route.page ? `page.${route.page}` : 'page.home'
    const label = t(titleKey)
    document.title = `${label === titleKey ? 'crypto-cbom' : label} · crypto-cbom`
  }, [route.page, t])

  const Page = pages[route.page]
  const tool = TOOLS.has(route.page)
  return (
    <TipProvider>
      <div className={`shell${FULL_BLEED.has(route.page) ? ' full' : tool ? ' tool' : ''}`}>
        <a className="skip-link" href="#main" onClick={e => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}>{lang === 'zh' ? '跳至正文' : 'Skip to content'}</a>
        <Sidebar desktop={desktop} open={drawer} onClose={() => setDrawer(false)} project={project} projects={data?.projects} />
        <div className="shell-main">
          <TopBar desktop={desktop} onOpen={() => setDrawer(true)} project={project} />
          <main id="main" tabIndex={-1}>
            {Page && <div className="gcc-watermark" aria-hidden="true"><GccEmblem /></div>}
            <AnimatePresence mode="wait">
              <motion.div key={`${route.page}/${route.id}`} className="route"
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}>
                <Suspense fallback={<Loading />}>
                  {Page ? <Page key={route.id} id={route.id} /> : <Home />}
                </Suspense>
              </motion.div>
            </AnimatePresence>
          </main>
          {!tool && (
            <footer className="footer" title={t('footer.note')}>
              <span>{t('footer.license')}</span>
              {data && <span>{t('footer.generated')} <time dateTime={data.generated_at}>{data.generated_at.slice(0, 10)}</time></span>}
            </footer>
          )}
        </div>
        <SearchPalette />
      </div>
    </TipProvider>
  )
}
