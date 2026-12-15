import { create } from 'zustand'
import type { Lang } from './i18n'

type Theme = 'dark' | 'light'
/** Plain mode explains first and hides rule ids, commit SHAs and PURLs; expert mode shows every detail. */
export type Mode = 'plain' | 'expert'

function initialLang(): Lang {
  const fromHash = location.hash.match(/^#\/(zh|en)\b/)?.[1] as Lang | undefined
  if (fromHash) return fromHash
  try {
    const saved = localStorage.getItem('cbom.lang')
    if (saved === 'zh' || saved === 'en') return saved
  } catch { /* storage blocked */ }
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

function initialMode(): Mode {
  try {
    const saved = localStorage.getItem('cbom.mode')
    if (saved === 'plain' || saved === 'expert') return saved
  } catch { /* storage blocked */ }
  return 'plain'
}

interface State {
  lang: Lang
  theme: Theme
  mode: Mode
  searchOpen: boolean
  includeNonprod: boolean
  setLang: (l: Lang) => void
  toggleTheme: () => void
  setMode: (m: Mode) => void
  setSearchOpen: (v: boolean) => void
  setIncludeNonprod: (v: boolean) => void
}

export const useStore = create<State>((set, get) => ({
  lang: initialLang(),
  theme: (document.documentElement.dataset.theme as Theme) || 'dark',
  mode: initialMode(),
  searchOpen: false,
  includeNonprod: false,
  setLang: (lang) => {
    try { localStorage.setItem('cbom.lang', lang) } catch { /* ignore */ }
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
    set({ lang })
  },
  toggleTheme: () => {
    const theme = get().theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('cbom.theme', theme) } catch { /* ignore */ }
    set({ theme })
  },
  setMode: (mode) => {
    try { localStorage.setItem('cbom.mode', mode) } catch { /* ignore */ }
    set({ mode })
  },
  setSearchOpen: (searchOpen) => set({ searchOpen }),
  setIncludeNonprod: (includeNonprod) => set({ includeNonprod }),
}))
