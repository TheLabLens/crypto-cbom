import assert from 'node:assert/strict'
import { test } from 'node:test'
import { en } from './i18n/en.ts'
import { zh } from './i18n/zh.ts'
import { activePage, ALL_PAGES, GROUPS, SHORTCUTS, TRACKS } from './nav.ts'
import { PAGE_IDS } from './routes.ts'

test('sidebar and search destinations are registered and translated', () => {
  assert.deepEqual(GROUPS.map(g => g.key), ['nav.overview', 'nav.audiences', 'nav.tracks', 'nav.crypto', 'nav.tools', 'nav.docs'])
  for (const group of GROUPS) {
    for (const dict of [zh, en]) assert.ok(dict[group.key], group.key)
  }
  assert.deepEqual(GROUPS.map((g) => g.pages.map((p) => p.page)), [
    ['', 'board', 'articles'], ['builders', 'ethereum', 'cex', 'funders', 'for'], ['chains', 'wallets', 'bridges', 'defi', 'zk'],
    ['libraries', 'primitives'], ['atlas', 'compare', 'matrix', 'applications', 'flow'], ['data', 'method', 'contribute'],
  ])
  assert.deepEqual(SHORTCUTS.map(p => p.page), GROUPS.flatMap(g => g.pages.map(p => p.page)))
  for (const key of ['guide', 'glossary', 'demo']) assert.ok(!PAGE_IDS.some(page => page === key))
  for (const tab of ['guide', 'glossary']) {
    const item = ALL_PAGES.find(p => p.key === tab)
    assert.equal(item?.page, 'method')
    assert.deepEqual(item?.query, { tab })
  }
  for (const page of ALL_PAGES) {
    if (page.page) assert.ok(PAGE_IDS.includes(page.page), page.page)
    for (const dict of [zh, en]) {
      assert.ok(dict[page.title], page.title)
      assert.ok(dict[page.desc], page.desc)
    }
  }
})

test('category links and detail pages highlight their parent', () => {
  for (const [route, categories] of Object.entries(TRACKS)) {
    for (const cat of categories) {
      assert.equal(activePage('type', cat), route)
      assert.equal(activePage('project', cat), route)
    }
  }
  assert.equal(activePage('type', 'CEX'), undefined)
  assert.equal(activePage('library'), 'libraries')
  assert.equal(activePage('primitive'), 'primitives')
  assert.equal(activePage('glossary'), 'method')
})

test('legacy pages and unlisted categories remain searchable', () => {
  const keys = new Set(ALL_PAGES.map((p) => p.key))
  assert.equal(keys.size, ALL_PAGES.length)
  for (const key of ['single-points', 'glossary', 'guide', 'projects', 'quantum', 'ai-math', 'scores', 'onchain', 'lenses']) {
    assert.ok(keys.has(key), key)
  }
  for (const id of ['Infra', 'CEX', 'Custody']) assert.ok(ALL_PAGES.some((p) => p.page === 'type' && p.id === id))
})
test('the builders section is found by role and topic words', async () => {
  const { paletteScore, paletteValues } = await import('./lib/paletteScore.ts')
  for (const [dict, words] of [[zh, ['研究者', '依赖链', 'blast radius']], [en, ['researcher', 'blast radius', 'dependency chain']]] as const) {
    const values = paletteValues(dict as Record<string, string>, ALL_PAGES)
    for (const w of words) {
      const best = values.map(v => [v.key, paletteScore(v.value, w)] as const).sort((a, b) => b[1] - a[1])[0]
      assert.equal(best[0], 'builders', `${w}: ${best[0]}`)
    }
  }
})
test('the Ethereum section and the articles page are found by topic words', async () => {
  const { paletteScore, paletteValues } = await import('./lib/paletteScore.ts')
  const cases = [[zh, [['以太坊', 'ethereum'], ['Vitalik', 'ethereum'], ['文章', 'articles']]],
    [en, [['Ethereum', 'ethereum'], ['Vitalik', 'ethereum'], ['articles', 'articles']]]] as const
  for (const [dict, words] of cases) {
    const values = paletteValues(dict as Record<string, string>, ALL_PAGES)
    for (const [w, key] of words) {
      const best = values.map(v => [v.key, paletteScore(v.value, w)] as const).sort((a, b) => b[1] - a[1])[0]
      assert.equal(best[0], key, `${w}: ${best[0]}`)
    }
  }
})

test('the exchanges & custody section is found by topic words', async () => {
  const { paletteScore, paletteValues } = await import('./lib/paletteScore.ts')
  const cases = [[zh, ['交易所', '托管', 'MPC', '门限签名', '储备证明']], [en, ['custody', 'MPC', 'threshold', 'reserves']]] as const
  for (const [dict, words] of cases) {
    const values = paletteValues(dict as Record<string, string>, ALL_PAGES)
    for (const w of words) {
      // The Custody category page ("托管机构") may rank first for 托管; the section must be in the first two.
      const top = values.map(v => [v.key, paletteScore(v.value, w)] as const).sort((a, b) => b[1] - a[1]).slice(0, 2)
      assert.ok(top.some(([k, score]) => k === 'cex' && score >= 0.8), `${w}: ${top.map(x => x[0])}`)
    }
  }
})

test('the funders section is found by funding words', async () => {
  const { paletteScore, paletteValues } = await import('./lib/paletteScore.ts')
  const cases = [[zh, ['资助', '研究方向']], [en, ['funding', 'grant']]] as const
  for (const [dict, words] of cases) {
    const values = paletteValues(dict as Record<string, string>, ALL_PAGES)
    for (const w of words) {
      const best = values.map(v => [v.key, paletteScore(v.value, w)] as const).sort((a, b) => b[1] - a[1])[0]
      assert.equal(best[0], 'funders', `${w}: ${best[0]}`)
    }
  }
})
