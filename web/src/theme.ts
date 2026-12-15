// Concrete colours for WebGL and chart code, which cannot read CSS variables per element.
export type ThemeName = 'dark' | 'light'

export const FAMILY_HUES: Record<string, string> = {
  ECC: '#35d6ff', Pairing: '#b48cff', 'Hash-based': '#2fe0c4', Symmetric: '#7f9cff', Lattice: '#9cf06b',
  ZK: '#f1cf68', RSA: '#ff7a9c', 'Finite-field': '#ffb14a', Isogeny: '#ff6bd6', 'Code-based': '#d2e05a', Other: '#8fa3bf',
}
export const CATEGORY_HUES: Record<string, string> = {
  L1: '#35d6ff', L2: '#2fe0c4', Bridge: '#ffb14a', ZK: '#b48cff', DeFi: '#ff7a9c', Wallet: '#9cf06b', Infra: '#7f9cff', Other: '#8fa3bf',
  CEX: '#f1cf68', Custody: '#c792ff', Privacy: '#ff6bd6',
}
/** Grade colours A–E (teal → yellow → orange-red) and "?" for no grade. Each is ≥4.5:1 against both page
 *  backgrounds of its theme, and the badge ink is ≥4.5:1 on each fill (checked in the R6 review notes). */
export const GRADE_HUES = {
  dark: { A: '#2fe0c4', B: '#8fdc5a', C: '#e9d25a', D: '#ff9f45', E: '#ff6b5b', '?': '#8a94a6' },
  light: { A: '#04776a', B: '#3f7a12', C: '#866a00', D: '#b5520a', E: '#c22f2b', '?': '#5f6b7e' },
} as const
export type GradeKey = keyof typeof GRADE_HUES.dark

export function palette(theme: ThemeName) {
  const dark = theme === 'dark'
  return {
    dark,
    text: dark ? '#e6edf6' : '#0b1320',
    text2: dark ? '#a5b2c5' : '#3f4c60',
    text3: dark ? '#6c7a90' : '#6c788b',
    line: dark ? '#172131' : '#dbe1ea',
    lineStrong: dark ? '#24334a' : '#c3ccd9',
    bg: dark ? '#05080d' : '#f4f6f9',
    raised: dark ? '#0a0f17' : '#ffffff',
    accent: dark ? '#2fe0c4' : '#057a6c',
    ev: {
      claim: dark ? '#e9b949' : '#b07f00', dep: dark ? '#5f9cff' : '#2563d4', depNonprod: dark ? '#56627a' : '#9aa3b3',
      path: dark ? '#a3aec2' : '#66738a', source: dark ? '#2fe0c4' : '#04897a', onchain: dark ? '#a6ee5c' : '#4f8f12',
      search: dark ? '#c792ff' : '#7b3fd1',
    },
    q: {
      vulnerable_shor: dark ? '#ff8f45' : '#d4580d', vulnerable_grover: dark ? '#e9d25a' : '#a68a00',
      quantum_safe: dark ? '#2fe0c4' : '#04897a', unknown: dark ? '#7c879b' : '#8a94a6',
    } as Record<string, string>,
    grade: GRADE_HUES[theme] as Record<GradeKey, string>,
    gradeInk: dark ? '#05080d' : '#ffffff',
    family: (f: string) => (dark ? FAMILY_HUES[f] ?? '#8fa3bf' : shade(FAMILY_HUES[f] ?? '#8fa3bf', 0.72)),
    category: (c: string) => (dark ? CATEGORY_HUES[c] ?? '#8fa3bf' : shade(CATEGORY_HUES[c] ?? '#8fa3bf', 0.72)),
  }
}
export type Palette = ReturnType<typeof palette>

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16)
  const c = (v: number) => Math.round(v * k).toString(16).padStart(2, '0')
  return `#${c(n >> 16)}${c((n >> 8) & 255)}${c(n & 255)}`
}
