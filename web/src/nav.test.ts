import assert from 'node:assert/strict'
import { test } from 'node:test'
import { en } from './i18n/en.ts'
import { zh } from './i18n/zh.ts'
import { activePage, ALL_PAGES, DIRECT, GROUPS, SHORTCUTS, TRACKS } from './nav.ts'
import { PAGE_IDS } from './routes.ts'

test('header and search destinations are registered and translated', () => {
  assert.deepEqual(DIRECT.map((p) => p.page), ['board', 'chains', 'wallets', 'bridges', 'defi', 'zk'])
  assert.deepEqual(GROUPS.map((g) => g.pages.map((p) => p.page)), [
    ['libraries', 'primitives'], ['atlas', 'compare', 'matrix', 'applications', 'flow'], ['data', 'method', 'contribute'],
  ])
  assert.deepEqual(SHORTCUTS.map(p => p.page), ['', ...DIRECT.map(p => p.page), ...GROUPS.flatMap(g => g.pages.map(p => p.page))])
  for (const key of ['guide', 'glossary', 'demo']) assert.ok(!PAGE_IDS.some(page => page === key))
  for (const tab of ['guide', 'glossary']) {
    const item = ALL_PAGES.find(p => p.key === tab)
    assert.equal(item?.page, 'method')
    assert.deepEqual(item?.query, { tab })
  }
  for (const page of [...DIRECT, ...GROUPS.flatMap((g) => g.pages), ...ALL_PAGES]) {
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

test('legacy pages and off-header categories remain searchable', () => {
  const keys = new Set(ALL_PAGES.map((p) => p.key))
  assert.equal(keys.size, ALL_PAGES.length)
  for (const key of ['single-points', 'glossary', 'guide', 'projects', 'quantum', 'ai-math', 'scores', 'onchain', 'lenses']) {
    assert.ok(keys.has(key), key)
  }
  for (const id of ['Infra', 'CEX', 'Custody']) assert.ok(ALL_PAGES.some((p) => p.page === 'type' && p.id === id))
})
