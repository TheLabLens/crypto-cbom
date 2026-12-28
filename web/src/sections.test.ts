import assert from 'node:assert/strict'
import { test } from 'node:test'
import { en } from './i18n/en.ts'
import { zh } from './i18n/zh.ts'
import { GROUPS } from './nav.ts'
import { PAGE_IDS } from './routes.ts'
import { SECTIONS } from './sections.ts'
test('every audience section is a page, has texts and sits in the By role group', () => {
  const group = GROUPS.find(g => g.key === 'nav.audiences')
  assert.ok(group)
  for (const s of SECTIONS) {
    assert.ok((PAGE_IDS as readonly string[]).includes(s.page), s.page)
    assert.ok(group.pages.some(p => p.page === s.page), s.page)
    for (const dict of [zh, en] as Record<string, string>[]) {
      for (const k of ['title', 'q', 'fact']) assert.ok(dict[`sec.${s.id}.${k}`], `sec.${s.id}.${k}`)
    }
  }
  assert.equal(SECTIONS[0].fact({ counts: { alone_libraries: 75, alone_projects: 162 } } as never)?.libs, 75)
  assert.equal(SECTIONS[0].fact({ counts: {} } as never), null)
  assert.deepEqual(SECTIONS.map(s => s.id), ['builders', 'ethereum', 'cex', 'funders'])
  assert.deepEqual(SECTIONS[1].fact({ counts: { eth_concerns: 24, eth_posts: 26, eth_projects: 143 } } as never), { concerns: 24, posts: 26, projects: 143 })
  assert.equal(SECTIONS[1].fact({ counts: {} } as never), null)
  assert.deepEqual(SECTIONS[2].fact({ counts: { cex_projects: 10, cex_repos: 47 } } as never), { projects: 10, repos: 47 })
  assert.equal(SECTIONS[2].fact({ counts: {} } as never), null)
  assert.deepEqual(SECTIONS[3].fact({ counts: { fund_directions: 10, fund_top10_share: 49.3 } } as never), { directions: 10, share: 49.3 })
  assert.equal(SECTIONS[3].fact({ counts: {} } as never), null)
})
