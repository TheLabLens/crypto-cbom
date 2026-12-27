// AC-10: every touched count in the Ethereum section carries the same caveat, rendered from the column.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { en } from '../../i18n/en.ts'
import { zh } from '../../i18n/zh.ts'
import { columnNotes, touchColumn, TOUCH_HEADER, TOUCH_NOTE } from './columns.ts'

test('the touched column factory attaches the caveat key', () => {
  const col = touchColumn<{ n: number }>(k => k, { value: r => r.n, total: () => 10, cell: (n, m) => `${n}/${m}` })
  assert.equal(col.note, TOUCH_NOTE)
  assert.equal(col.header, TOUCH_HEADER)
  assert.equal(col.render({ n: 3 }), '3/10')
  assert.equal(col.sort?.({ n: 3 }), 3)
  assert.deepEqual(columnNotes([col, { key: 'x', header: 'x', render: () => null }]), [TOUCH_NOTE])
  for (const dict of [zh, en] as Record<string, string>[]) {
    assert.ok(dict[TOUCH_NOTE], TOUCH_NOTE)
    assert.ok(dict[TOUCH_HEADER], TOUCH_HEADER)
  }
})

test('touched columns are only made by the factory and only rendered through EthTable', () => {
  const dir = new URL('.', import.meta.url)
  const files = readdirSync(dir).filter(f => f.endsWith('.tsx'))
  assert.ok(files.length >= 5, files.join())
  for (const f of files) {
    const src = readFileSync(new URL(f, dir), 'utf8')
    assert.ok(!src.includes(`'${TOUCH_HEADER}'`), `${f} builds its own touched header`)
    if (/\btouch(<[^>]*>)?\(/.test(src) && f !== 'table.tsx') assert.ok(src.includes('<EthTable'), `${f} uses touch() outside EthTable`)
  }
})
