import assert from 'node:assert/strict'
import { test } from 'node:test'
import { colMinSum } from './gridWidth.ts'

test('colMinSum reads px widths and minmax minimums', () => {
  assert.equal(colMinSum(['36px']), 36)
  assert.equal(colMinSum(['minmax(160px, 1.4fr)']), 160)
  assert.equal(colMinSum(['1fr']), 0)
  assert.equal(colMinSum(['minmax(0, 1fr)', undefined]), 0)
  assert.equal(colMinSum(['36px', 'minmax(160px, 1.4fr)', '1fr', undefined, '70px']), 266)
})
test('the projects table columns (design §5.6) sum to 1276 px', () => {
  // pick, name, type, grade, risk, dims, driver, repos, primitives, evidence, quantum, scanned
  assert.equal(colMinSum(['36px', 'minmax(170px, 2fr)', '130px', '84px', '76px', '110px', 'minmax(200px, 2fr)', '72px', '90px', '110px', 'minmax(110px, 1fr)', '88px']), 1276)
})
test('the type page columns (design §5.8) sum to 1092 px', () => {
  // tick, project, grade, risk, dimensions, driver, parts, repos, primitives, shor, scanned
  assert.equal(colMinSum(['36px', 'minmax(160px, 1.4fr)', '70px', '64px', '110px', 'minmax(200px, 2fr)', 'minmax(160px, 1.4fr)', '64px', '84px', '64px', '80px']), 1092)
})
