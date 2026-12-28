// Audience path config checks (design §16). Reads the committed fixtures only.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { AUDIENCES } from './audiences.ts'
import type { Library, Summary } from './data.ts'
import { en } from './i18n/en.ts'
import { zh } from './i18n/zh.ts'
import { PAGE_IDS } from './routes.ts'

const read = <T>(f: string) => JSON.parse(fs.readFileSync(new URL(`./lib/__fixtures__/${f}`, import.meta.url), 'utf8')) as T
const summary = read<Summary>('summary-small.json')
const libs = read<Library[]>('libs-small.json')
const have = {
  project: new Set(summary.projects.map((p) => p.id)),
  primitive: new Set(summary.algorithms.map((a) => a.id)),
  library: new Set(libs.map((l) => l.id)),
}

test('eight audiences with three to five steps each', () => {
  assert.equal(AUDIENCES.length, 8)
  assert.equal(new Set(AUDIENCES.map((a) => a.id)).size, 8)
  for (const a of AUDIENCES) assert.ok(a.steps.length >= 3 && a.steps.length <= 5, a.id)
})

test('every internal target is a known page and external targets carry a URL', () => {
  for (const a of AUDIENCES) for (const s of a.steps) {
    if (s.to.page === 'external') assert.match(s.to.url ?? '', /^https:\/\//)
    else assert.ok((PAGE_IDS as readonly string[]).includes(s.to.page), `${a.id}.${s.key}`)
  }
})

test('audience sections are known pages', () => {
  for (const a of AUDIENCES) if (a.section) assert.ok((PAGE_IDS as readonly string[]).includes(a.section), a.id)
  assert.deepEqual(AUDIENCES.filter((a) => a.section).map((a) => a.id), ['exchange', 'foundation', 'researcher', 'engineer'])
  assert.equal(AUDIENCES.find((a) => a.id === 'foundation')?.section, 'funders')
})
test('examples and entity step targets exist in the fixtures', () => {
  for (const a of AUDIENCES) {
    for (const e of a.examples) assert.ok(have[e.kind].has(e.id), `${a.id}: ${e.kind} ${e.id}`)
    for (const s of a.steps) {
      const p = s.to.page
      if (s.to.id && (p === 'project' || p === 'library' || p === 'primitive')) assert.ok(have[p].has(s.to.id), `${a.id}.${s.key}: ${s.to.id}`)
    }
  }
})

test('every audience text exists in both languages', () => {
  for (const dict of [zh, en] as Record<string, string>[]) for (const a of AUDIENCES) {
    for (const k of ['title', 'q', 'lede', 'kw']) assert.ok(dict[`aud.${a.id}.${k}`], `aud.${a.id}.${k}`)
    for (const s of a.steps) {
      assert.ok(dict[`aud.${a.id}.step.${s.key}`], `aud.${a.id}.step.${s.key}`)
      assert.ok(dict[`aud.${a.id}.step.${s.key}.d`], `aud.${a.id}.step.${s.key}.d`)
    }
  }
})
