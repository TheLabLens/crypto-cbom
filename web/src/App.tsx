import { lazy, Suspense, useEffect } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { GccEmblem, GccLogo } from './components/GccLogo'
import { Header } from './components/Header'
import { TipProvider } from './components/kit'
import { SearchPalette } from './components/Search'
import { Loading } from './components/ui'
import { useT } from './i18n'
import { href, navigate, useRoute } from './router'
import { useStore } from './store'
import { REPO, TRACKS } from './nav'
import { Home } from './pages/Home'
import type { PageId } from './routes'

const TypePage = lazy(() => import('./pages/Type'))
const pages = {
  chains: lazy(() => import('./pages/Chains')), wallets: TypePage, bridges: TypePage, defi: TypePage, zk: TypePage,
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
  type: TypePage,
  scores: lazy(() => import('./pages/Scores')),
  'single-points': lazy(() => import('./pages/SinglePoints')),
  guide: lazy(() => import('./pages/Guide')),
  glossary: lazy(() => import('./pages/Glossary')),
  contribute: lazy(() => import('./pages/Contribute')),
  'ai-math': lazy(() => import('./pages/AiMath')),
  quantum: lazy(() => import('./pages/Quantum')),
  lenses: lazy(() => import('./pages/Lenses')),
  lens: lazy(() => import('./pages/Lens')),
  onchain: lazy(() => import('./pages/Onchain')),
  method: lazy(() => import('./pages/Method')),
  data: lazy(() => import('./pages/Data')),
  for: lazy(() => import('./pages/Paths')),
  compare: lazy(() => import('./pages/Compare')),
} satisfies Record<PageId, React.LazyExoticComponent<(p: { id: string }) => React.ReactNode>> as Partial<Record<string, React.LazyExoticComponent<(p: { id: string }) => React.ReactNode>>>

const FULL_BLEED = new Set(['atlas', 'matrix'])
/** Old routes replaced by the two-dimensional directory; the id (a category) carries over. */
const REDIRECTS: Partial<Record<string, string>> = { ecosystems: 'directory', ecosystem: 'type' }

export function App() {
  const route = useRoute()
  const { lang, setLang } = useStore()
  const { t } = useT()

  useEffect(() => {
    const target = REDIRECTS[route.page]
    if (!/^#\/(zh|en)\b/.test(location.hash)) navigate(href(lang, route.page, route.id), true)
    else if (target) navigate(href(route.lang, target, route.id), true)
    else if (route.lang !== lang) setLang(route.lang)
  }, [route, lang, setLang])
  useEffect(() => { window.scrollTo({ top: 0 }) }, [route.page, route.id])
  useEffect(() => { document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en' }, [lang])
  useEffect(() => {
    const titleKey = route.page ? `page.${route.page}` : 'page.home'
    const label = t(titleKey)
    document.title = `${label === titleKey ? 'crypto-cbom' : label} · crypto-cbom`
  }, [route.page, t])

  const redirecting = !!REDIRECTS[route.page]
  const Page = pages[route.page]
  const categories = Page === TypePage && Object.hasOwn(TRACKS, route.page) ? TRACKS[route.page as keyof typeof TRACKS] : undefined
  const id = categories?.find((cat) => cat === route.query.get('type')) ?? categories?.[0] ?? route.id
  const full = FULL_BLEED.has(route.page)
  return (
    <TipProvider>
      <div className={`shell${full ? ' full' : ''}`}>
        <a className="sr-only" href="#main">Skip to content</a>
        <Header />
        <main id="main">
          {Page && <div className="gcc-watermark" aria-hidden="true"><GccEmblem /></div>}
          <AnimatePresence mode="wait">
            <motion.div key={`${route.page}/${route.id}`} className="route"
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}>
              <Suspense fallback={<Loading />}>
                {redirecting ? <Loading /> : Page ? <Page key={id} id={id} /> : <Home />}
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
        {!full && (
          <footer className="footer">
            <div className="inner">
              <span>{t('footer.note')}</span>
              <span className="footer-links">
                <a href={`${REPO}/blob/main/NOTICE`}>NOTICE</a>
                <a href={REPO}>{t('common.github')}</a>
                <a href={`${REPO}/releases`}>{t('common.download')}</a>
                <a className="footer-support" href="https://www.gccofficial.org/" target="_blank" rel="noopener noreferrer">
                  {lang === 'zh' ? '由' : 'Initiated and supported by'} <GccLogo /> {lang === 'zh' && '发起并支持'}
                </a>
              </span>
            </div>
          </footer>
        )}
        <SearchPalette />
      </div>
    </TipProvider>
  )
}
