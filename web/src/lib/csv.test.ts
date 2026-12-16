import assert from 'node:assert/strict'
import { test } from 'node:test'
import { csvFileName, slug, toCsv } from './csv.ts'

test('starts with a BOM, uses CRLF and ends with a line break', () => {
  assert.equal(toCsv(['a', 'b'], [[1, 2]]), '\uFEFFa,b\r\n1,2\r\n')
})

test('quotes commas, quotes, newlines and edge spaces', () => {
  const out = toCsv(['x'], [['a,b'], ['say "hi"'], ['two\nlines'], ['cr\rhere'], [' lead'], ['trail '], ['plain']])
  assert.ok(out.includes('"cr\rhere"\r\n'))
  assert.ok(out.includes('"a,b"\r\n'))
  assert.ok(out.includes('"say ""hi"""\r\n'))
  assert.ok(out.includes('"two\nlines"\r\n'))
  assert.ok(out.includes('" lead"\r\n'))
  assert.ok(out.includes('"trail "\r\n'))
  assert.ok(out.includes('\r\nplain\r\n'))
})

test('guards spreadsheet formulas', () => {
  const out = toCsv(['x'], [['=SUM(A1)'], ['+1'], ['-2'], ['@noble/curves'], ['\tx'], ['pkg:npm/%40noble/curves']])
  const lines = out.slice(1).split('\r\n')
  assert.deepEqual(lines.slice(1, 5), ["'=SUM(A1)", "'+1", "'-2", "'@noble/curves"])
  assert.equal(lines[5], "'\tx")
  assert.equal(lines[6], 'pkg:npm/%40noble/curves')
})

test('numbers are written as is and nulls as empty fields', () => {
  assert.equal(toCsv(['a', 'b', 'c', 'd'], [[-1.5, null, undefined, 0]]), '\uFEFFa,b,c,d\r\n-1.5,,,0\r\n')
})

test('keeps the header language', () => {
  assert.ok(toCsv(['项目', '等级'], []).startsWith('\uFEFF项目,等级\r\n'))
})

test('file names and slugs', () => {
  assert.equal(csvFileName('projects', '2025-01-02'), 'crypto-cbom-projects-2025-01-02.csv')
  assert.equal(slug('github.com/crate-crypto/go-ipa'), 'github-com-crate-crypto-go-ipa')
  assert.equal(slug('@noble/curves'), 'noble-curves')
  assert.equal(slug('x'.repeat(80)).length, 60)
})
