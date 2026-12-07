import { create } from 'zustand'
import type { Lang } from './i18n'

type Theme = 'dark' | 'light'

function initialLang(): Lang {
  const fromHash = location.hash.match(/^#\/(zh|en)\b/)?.[1] as Lang | undefined
  if (fromHash) return fromHash
  try {
    const saved = localStorage.getItem('cbom.lang')
    if (saved === 'zh' || saved === 'en') return saved
  } catch { /* storage blocked */ }
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

interface State {
  lang: Lang
  theme: Theme
  searchOpen: boolean
  includeNonprod: boolean
  setLang: (l: Lang) => void
  toggleTheme: () => void
  setSearchOpen: (v: boolean) => void
  setIncludeNonprod: (v: boolean) => void
}

export const useStore = create<State>((set, get) => ({
  lang: initialLang(),
  theme: (document.documentElement.dataset.theme as Theme) || 'dark',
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
  setSearchOpen: (searchOpen) => set({ searchOpen }),
  setIncludeNonprod: (includeNonprod) => set({ includeNonprod }),
}))
