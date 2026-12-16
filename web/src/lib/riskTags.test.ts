// Every risk tag of the committed fixture (which carries all algorithms) has a translation in both languages.
// Regenerate the fixture with scripts/summary-fixture.mts when keys for new tags are added.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import type { Summary } from '../data.ts'
import { en } from '../i18n/en.ts'
import { zh } from '../i18n/zh.ts'

const summary = JSON.parse(fs.readFileSync(new URL('./__fixtures__/summary-small.json', import.meta.url), 'utf8')) as Summary
const tags = [...new Set(summary.algorithms.flatMap((a) => a.risk))].sort()

test('every risk tag has a zh and en label', () => {
  assert.ok(tags.length > 0)
  for (const [lang, dict] of [['zh', zh], ['en', en]] as const) {
    const missing = tags.filter((tag) => !(dict as Record<string, string>)[`risk.${tag}`]?.trim())
    assert.deepEqual(missing, [], `${lang} is missing risk labels`)
  }
})
