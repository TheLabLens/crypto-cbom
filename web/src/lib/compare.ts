// Compare view input (design §7.1): at most four known project ids, duplicates and unknown ids removed.
export const MAX_COMPARE = 4

const ID = /^[a-z0-9][a-z0-9._-]{0,63}$/

export function parseCompareIds(raw: string | null, known: ReadonlySet<string>): { ids: string[]; dropped: string[] } {
  const ids: string[] = []
  const dropped: string[] = []
  for (const part of (raw ?? '').split(',')) {
    const id = part.trim()
    if (!id || ids.includes(id)) continue
    if (!ID.test(id) || !known.has(id) || ids.length >= MAX_COMPARE) {
      if (!dropped.includes(id)) dropped.push(id)
      continue
    }
    ids.push(id)
  }
  return { ids, dropped }
}
