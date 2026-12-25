import assert from 'node:assert/strict'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { test } from 'node:test'
import { backing, logos } from './logos.ts'

const assets = new URL('../../public/', import.meta.url)
const projects = new URL('data/project/', assets)

test('logo index points to local files within the asset budget', () => {
  for (const [id, path] of Object.entries(logos)) {
    assert.match(path, /^logos\/[\w.-]+\.(png|webp|svg|jpe?g|avif)$/)
    assert.equal(path.slice(6, path.lastIndexOf('.')), id)
    const file = statSync(new URL(path, assets))
    assert.ok(file.isFile() && file.size > 0 && file.size <= 15_000, path)
  }
  // Include manual overrides and any generated files they supersede.
  const dir = new URL('logos/', assets)
  const total = readdirSync(dir).reduce((sum, file) => sum + statSync(new URL(file, dir)).size, 0)
  assert.ok(total > 0 && total <= 3_000_000)
})

test('contrast hints only apply to indexed logos', () => {
  for (const id of Object.keys(backing)) assert.ok(Object.hasOwn(logos, id))
})

// Exported project data is optional in a clean checkout.
test('local logos cover at least 95% of exported projects', { skip: !existsSync(projects) }, () => {
  const ids = readdirSync(projects).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5))
  const missing = ids.filter(id => !Object.hasOwn(logos, id))
  assert.ok(ids.length && missing.length <= ids.length * 0.05, missing.join(', '))
})
