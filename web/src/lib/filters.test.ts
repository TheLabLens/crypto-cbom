import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sanitize } from './filters.ts'

const allowed = { type: new Set(['CEX', 'L2']), grade: new Set(['A', 'B', '?']), purpose: new Set(['sdk']) }

test('keeps known values and drops unknown ones', () => {
  const { clean, dropped } = sanitize(new URLSearchParams('type=NOPE&grade=Z&purpose=sdk'), allowed)
  assert.equal(clean.toString(), 'purpose=sdk')
  assert.deepEqual(dropped, [['type', 'NOPE'], ['grade', 'Z']])
})

test('passes keys it does not check', () => {
  const { clean, dropped } = sanitize(new URLSearchParams('type=CEX&focus=x&section=mcp'), allowed)
  assert.equal(clean.toString(), 'type=CEX&focus=x&section=mcp')
  assert.deepEqual(dropped, [])
})

test('removes all without reporting it', () => {
  const { clean, dropped } = sanitize(new URLSearchParams('type=all&grade=%3F'), allowed)
  assert.equal(clean.get('type'), null)
  assert.equal(clean.get('grade'), '?')
  assert.deepEqual(dropped, [])
})

test('drops over-long values and truncates the report', () => {
  const long = 'C'.repeat(200)
  const { clean, dropped } = sanitize(new URLSearchParams({ type: long }), { type: new Set([long]) })
  assert.equal(clean.toString(), '')
  assert.equal(dropped[0][1], `${'C'.repeat(64)}…`)
})
test('accepts long members such as library ids', () => {
  const id = `pkg:golang/${'x'.repeat(56)}`
  assert.equal(id.length, 67)
  const { clean, dropped } = sanitize(new URLSearchParams({ lib: id }), { lib: new Set([id]) })
  assert.equal(clean.get('lib'), id)
  assert.deepEqual(dropped, [])
})
