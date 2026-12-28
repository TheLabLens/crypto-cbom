// 24-unit line art. Labels live in the surrounding link or control.
const paths = {
  home: 'M3 10l9-7 9 7v11h-6v-7H9v7H3z',
  menu: 'M3 5h18M3 12h18M3 19h18',
  close: 'M5 5l14 14M19 5L5 19',
  collapse: 'M3 4h18v16H3zM9 4v16M16 9l-3 3 3 3',
  expand: 'M3 4h18v16H3zM9 4v16M14 9l3 3-3 3',
  notice: 'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h6',
  board: 'M3 3h7v10H3zM14 3h7v6h-7zM3 17h7v4H3zM14 13h7v8h-7z',
  chains: 'M10 13a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1L11 5M14 11a5 5 0 0 0-7.1 0l-3 3A5 5 0 0 0 11 21l2-2',
  wallets: 'M20 8V6H6a2 2 0 0 1-.4-4H17v4M4 4v14a2 2 0 0 0 2 2h14v-5M21 10h-5a2.5 2.5 0 0 0 0 5h5zM16 12.5h.2',
  bridges: 'M2 16h20M6 20V4m12 16V4M2 11l4-5q6 12 12 0l4 5M10 11.5V16m4-4.5V16',
  defi: 'M2 9l10-6 10 6zM5 12v6m5-6v6m4-6v6m5-6v6M2 21h20',
  zk: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
  libraries: 'M3 4h4v16H3zM10 4v16M13 5l4-1 5 15-4 1zM3 8h4',
  primitives: 'M8 3H4v18h4M16 3h4v18h-4M12 8l4 4-4 4-4-4z',
  'single-points': 'M10.3 4a2 2 0 0 1 3.4 0L22 18a2 2 0 0 1-1.7 3H3.7A2 2 0 0 1 2 18zM12 9v5m0 3v.2',
  quantum: 'M12 12h.1M20 4C15-1-1 15 4 20S25 9 20 4ZM4 4C9-1 25 15 20 20S-1 9 4 4Z',
  'ai-math': 'M8 5h8M8 19h8M5 8v8M19 8v8M3 3h5v5H3zM16 3h5v5h-5zM3 16h5v5H3zM16 16h5v5h-5zM8 8l8 8M16 8l-8 8',
  atlas: 'M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6M20 12a8 8 0 1 1-8-8M17 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M14 10l4-4',
  compare: 'M12 2v20M3 6h6v12H3zM15 6h6v12h-6z',
  matrix: 'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18',
  applications: 'M9 3h6v6H9zM3 15h6v6H3zM15 15h6v6h-6zM12 9v3M6 15v-3h12v3',
  flow: 'M3 4v16M21 3v7m0 4v7M3 7c9 0 9 10 18 10M3 17c9 0 9-10 18-10',
  data: 'M3 6a9 3.5 0 1 0 18 0 9 3.5 0 1 0-18 0v12a9 3.5 0 0 0 18 0V6M3 12a9 3.5 0 0 0 18 0',
  method: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  contribute: 'M14 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-9M18 2l4 4-10 10-5 1 1-5z',
  external: 'M10 4H4v16h16v-6M14 3h7v7M21 3L10 14',
  export: 'M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5',
  filter: 'M3 5h18l-7 8v6l-4-2v-4z',
  check: 'M5 13l4 4L19 7',
  chevronRight: 'M9 6l6 6-6 6',
  search: 'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6',
  sun: 'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  moon: 'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
  builders: 'M12 3v5M5 16v-3h14v3M12 8v5M3 16h4v5H3zM10 16h4v5h-4zM17 16h4v5h-4zM9 3h6v5H9z',
  ethereum: 'M12 2 5 12l7 10 7-10zM5 12l7 3 7-3M12 2v13',
  cex: 'M4 5h16v14H4zM4 9h16M9 13a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 13h.01M7 19v2M17 19v2',
  funders: 'M12 21v-8M12 13c0-4 3-7 7-7 0 4-3 7-7 7zM12 13c0-3-2-6-6-6 0 3 2 6 6 6zM6 21h12',
  articles: 'M6 3h9l3 3v15H6zM9 9h6M9 13h6M9 17h4',
  for: 'M8 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0M4 21v-2a5 5 0 0 1 9-3M15 18h6m-3-3 3 3-3 3',
}
export type IconName = keyof typeof paths

export function Icon({ name, size = 16 }: { name: IconName; size?: 15 | 16 | 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}

export function SocialIcon({ name }: { name: 'github' | 'twitter' }) {
  return (
    <svg width="17" height="17" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      {name === 'twitter'
        ? <path fillRule="evenodd" d="M1 1h4.3l3.64 4.86L13.2 1h1.5L9.64 6.76 15.8 15h-4.3l-3.98-5.3L2.88 15H1.36l5.45-6.23zM3.2 2.1l8.85 11.8h1.54L4.74 2.1z" />
        : <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82A7.4 7.4 0 0 1 8 3.86c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />}
    </svg>
  )
}
