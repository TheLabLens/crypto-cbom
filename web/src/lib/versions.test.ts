import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { major, majors, maxVersion } from './versions.ts'

// Shared with tests/test_articles.py, so the page and the article checker read versions the same way.
const fx = JSON.parse(fs.readFileSync(new URL('../../../tests/fixtures/version-majors.json', import.meta.url), 'utf8')) as
  { versions: string[]; major: (number | null)[]; majors: string[]; max: string }

test('major is the first run of digits', () => {
  assert.deepEqual(fx.versions.map(major), fx.major.map(m => m == null ? null : String(m)))
})

test('majors are distinct and sorted numerically', () => {
  assert.deepEqual(majors(fx.versions), fx.majors)
  assert.deepEqual(majors(['10.1', '9.0', 'v10']), ['9', '10'])
  assert.deepEqual(majors(['catalog:']), [])
})

test('the highest version compares every digit run', () => {
  assert.equal(maxVersion(fx.versions), fx.max)
  assert.equal(maxVersion(['0.0.5', '0.0.12', '^0.0.3']), '0.0.12')
  assert.equal(maxVersion(['workspace:*']), null)
})
