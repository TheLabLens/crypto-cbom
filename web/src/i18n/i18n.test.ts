// Dictionary checks: both languages define the same keys and no string is empty.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { en } from './en.ts'
import { zh } from './zh.ts'
test('zh and en define the same keys', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort())
})
for (const [lang, dict] of [['zh', zh], ['en', en]] as const) {
  test(`${lang} has no empty strings`, () => {
    const empty = Object.entries(dict).filter(([, v]) => typeof v !== 'string' || !v.trim()).map(([k]) => k)
    assert.deepEqual(empty, [])
  })
}
