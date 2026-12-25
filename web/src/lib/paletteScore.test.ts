// AC-3: palette queries rank the expected page first in both languages, above audience paths and entities.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { AUDIENCES } from '../audiences.ts'
import type { Library, Summary } from '../data.ts'
import { en } from '../i18n/en.ts'
import { zh } from '../i18n/zh.ts'
import { ALL_PAGES } from '../nav.ts'
import { audienceValue, entityValues, paletteScore, paletteValues, PATH } from './paletteScore.ts'

const read = <T>(f: string) => JSON.parse(fs.readFileSync(new URL(`./__fixtures__/${f}`, import.meta.url), 'utf8')) as T
const summary = read<Summary>('summary-small.json')
const libs = read<Library[]>('libs-small.json')
const entities = entityValues(summary, libs)
const entityList = [...entities.projects, ...entities.primitives, ...entities.libraries].map((e) => ({ key: `entity:${e.id}`, value: e.value }))

const CASES: [string, string][] = [['MCP', 'data'], ['CSV', 'projects'], ['compare', 'compare'], ['量子', 'quantum']]

for (const [lang, dict] of [['zh', zh], ['en', en]] as const) {
  const d = dict as Record<string, string>
  const pages = paletteValues(d, ALL_PAGES)
  const paths = AUDIENCES.map((a) => ({ key: `path:${a.id}`, value: audienceValue(d, a.id) }))
  for (const [query, expected] of CASES) {
    test(`${lang}: "${query}" ranks ${expected} first`, () => {
      const scored = [...pages, ...paths, ...entityList].map((x) => ({ key: x.key, score: paletteScore(x.value, query) }))
        .sort((a, b) => b.score - a.score)
      assert.equal(scored[0].key, expected, JSON.stringify(scored.slice(0, 4)))
      assert.ok(scored[0].score > scored[1].score, JSON.stringify(scored.slice(0, 4)))
    })
  }
}

test('audience items score at most half and pages that match score at least 0.6', () => {
  assert.equal(paletteScore(`${PATH}MCP & tool users`, 'mcp'), 0.5)
  assert.equal(paletteScore('Data & MCP data MCP API', 'mcp'), 0.8)
  assert.equal(paletteScore('abcmcp', 'mcp'), 0.6)
  assert.equal(paletteScore('anything', ''), 1)
})

test('zero-use libraries and primitives remain searchable by id and name', () => {
  const values = entityValues({
    projects: [{ id: 'hidden', name: 'Off-menu project' }],
    algorithms: [{ id: 'unused', name: 'Unlinked primitive', projects: 0 }],
  }, [{ id: 'pkg:cargo/example', name: 'Example', projects: [] }])
  for (const group of Object.values(values)) {
    assert.equal(group.length, 1)
    assert.ok(paletteScore(group[0].value, group[0].id) > 0)
  }
})
