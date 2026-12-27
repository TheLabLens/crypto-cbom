// design-4 R3: the chains count of the schemes table always carries the node-client caveat.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { en } from '../../i18n/en.ts'
import { zh } from '../../i18n/zh.ts'
import { CHAINS_HEADER, chainsColumn, columnNotes, SCHEME_NOTE } from './columns.ts'

test('the chains column factory attaches the scheme caveat key', () => {
  const col = chainsColumn<{ n: number }>(k => k, { value: r => r.n, cell: n => `${n}` })
  assert.equal(col.note, SCHEME_NOTE)
  assert.equal(col.header, CHAINS_HEADER)
  assert.equal(col.render({ n: 3 }), '3')
  assert.deepEqual(columnNotes([col, { key: 'x', header: 'x', render: () => null }]), [SCHEME_NOTE])
  for (const dict of [zh, en] as Record<string, string>[]) {
    assert.ok(dict[SCHEME_NOTE], SCHEME_NOTE)
    assert.ok(dict[CHAINS_HEADER], CHAINS_HEADER)
  }
})

test('the chains header is only built by the factory and rendered through CexTable', () => {
  const dir = new URL('.', import.meta.url)
  for (const f of readdirSync(dir).filter(f => f.endsWith('.tsx'))) {
    const src = readFileSync(new URL(f, dir), 'utf8')
    assert.ok(!src.includes(`'${CHAINS_HEADER}'`), `${f} builds its own chains header`)
    if (src.includes('chainsColumn(')) assert.ok(src.includes('<CexTable'), `${f} uses chainsColumn outside CexTable`)
  }
})
