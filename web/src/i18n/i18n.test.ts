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
test('the funders section never speaks of investment, except in its not-advice line', () => {
  const funders = (k: string) => k.startsWith('fund.') || k.startsWith('sec.funders.') || k === 'kw.funders' || k.startsWith('page.funders')
  for (const [dict, word] of [[zh, /投资/], [en, /invest/i]] as const) {
    const bad = Object.entries(dict).filter(([k, v]) => funders(k) && k !== 'fund.notAdvice' && word.test(v)).map(([k]) => k)
    assert.deepEqual(bad, [])
    assert.ok(word.test((dict as Record<string, string>)['fund.notAdvice']))
  }
})
