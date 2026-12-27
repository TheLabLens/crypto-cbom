// lib/deps.ts against a hand-written fixture (v6 design-1 §5): kinds, blast radius, exact per-repo chains,
// carriers, coverage and guarded indices.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { aloneSummary, blast, carriers, chainsTo, coverage, hasParent, indexDeps, pkgEco, pkgLabels, pkgName, type Deps } from './deps.ts'

const d = JSON.parse(fs.readFileSync(new URL('./__fixtures__/deps-small.json', import.meta.url), 'utf8')) as Deps
const ix = indexDeps(d)
const crypto = new Set(['pkg:cargo/c-crypto', 'pkg:cargo/d-crypto', 'pkg:golang/github.com/x/go-lib', 'pkg:npm/n8'])
const isCrypto = (id: string) => crypto.has(id)
const P = (name: string) => d.pkgs.findIndex(p => pkgName(p) === name)
const names = (paths: number[][]) => paths.map(p => p.map(i => pkgName(d.pkgs[i])).join('>'))

test('out-of-range rows are skipped and counted', () => {
  assert.equal(ix.skipped, 2)
  assert.throws(() => indexDeps({ ...d, version: 2 as 1 }), /unsupported version/)
})

test('a pair keeps its most direct kind', () => {
  assert.equal(ix.users.get(P('c-crypto'))?.get(0), 0)
  assert.equal(ix.users.get(P('c-crypto'))?.get(1), 1)
  assert.equal(ix.users.get(P('go-lib'))?.get(0), 3)
})

test('names and ecosystems drop prefixes and qualifiers', () => {
  assert.equal(pkgName('pkg:cargo/q-dep?vcs_url=https%3A%2F%2Fgithub.com%2Fx%2Fq'), 'q-dep')
  assert.equal(pkgName('pkg:npm/%40noble/hashes'), '@noble/hashes')
  assert.equal(pkgName('pkg:golang/github.com/x/go-lib'), 'go-lib')
  assert.equal(pkgEco('pkg:golang/github.com/x/go-lib'), 'golang')
})
test('labels show the path only where two packages share a name', () => {
  const l = pkgLabels(['pkg:golang/github.com/ethereum/go-verkle', 'pkg:golang/github.com/gballet/go-verkle', 'pkg:npm/%40noble/hashes'])
  assert.deepEqual([...l.values()], ['ethereum/go-verkle', 'gballet/go-verkle', '@noble/hashes'])
})

test('blast radius counts users by kind and parents by distinct project', () => {
  const b = blast(ix, P('c-crypto'), isCrypto)
  assert.deepEqual(b.byKind, [1, 1, 1, 0])
  assert.deepEqual(b.users.map(u => [d.projects[u.project], u.alone.length]).sort(), [['alpha', 1], ['beta', 0], ['gamma', 1]])
  assert.deepEqual(b.via.map(v => [pkgName(d.pkgs[v.pkg]), v.projects, v.crypto]), [['a-app', 1, false], ['b-mid', 1, false], ['d-crypto', 1, true]])
  assert.deepEqual(b.upstream.map(v => pkgName(d.pkgs[v.pkg])), ['d-crypto'])
  // f-extra -> d-crypto is in two repositories of the same project: one project.
  assert.deepEqual(blast(ix, P('d-crypto'), isCrypto).via.find(v => v.pkg === P('f-extra'))?.projects, 1)
})

test('chains exist edge for edge in one repository', () => {
  assert.deepEqual(names(chainsTo(ix, P('c-crypto'), 0).paths), ['a-app>b-mid>c-crypto'])
  // beta/r1 has q-dep>b-mid, beta/r2 has b-mid>d-crypto: q-dep>b-mid>d-crypto exists in neither.
  const beta = chainsTo(ix, P('d-crypto'), 1)
  assert.deepEqual(names(beta.paths), ['b-mid>d-crypto', 'f-extra>d-crypto'])
  assert.equal(beta.total, 2)
  const one = chainsTo(ix, P('d-crypto'), 1, { maxPaths: 1 })
  assert.equal(one.paths.length, 1)
  assert.equal(one.total, 2)
})

test('cycles are cut and depth and budget truncate', () => {
  assert.deepEqual(names(chainsTo(ix, P('d-crypto'), 2).paths), ['a-app>c-crypto>d-crypto'])
  // gamma/r1 reaches n8 through a depth-8 chain (listed first) and through a-app directly.
  const deep = chainsTo(ix, P('n8'), 2)
  assert.deepEqual(names(deep.paths), ['a-app>n8'])
  assert.deepEqual([deep.total, deep.truncated], [1, true])
  const full = chainsTo(ix, P('n8'), 2, { maxDepth: 8 })
  assert.deepEqual(full.paths.map(p => p.length), [2, 9])
  assert.equal(full.truncated, false)
  const tight = chainsTo(ix, P('n8'), 2, { maxDepth: 20, budget: 3 })
  assert.deepEqual([names(tight.paths), tight.truncated], [['a-app>n8'], true])
  assert.deepEqual(chainsTo(ix, P('go-lib'), 0), { paths: [], total: 0, truncated: false })
})

test('carriers rank parents by projects reached', () => {
  const c = carriers(ix, isCrypto)
  assert.deepEqual(c.slice(0, 4).map(x => [pkgName(d.pkgs[x.pkg]), x.projects]), [['a-app', 2], ['b-mid', 2], ['c-crypto', 1], ['d-crypto', 1]])
  assert.deepEqual(c[0].libs.map(l => pkgName(d.pkgs[l.pkg])), ['c-crypto', 'n8'])
  assert.equal(c.find(x => x.pkg === P('c-crypto'))?.crypto, true)
})

test('coverage counts pairs with a known parent per ecosystem', () => {
  assert.equal(hasParent(ix, P('c-crypto'), 1), false)
  assert.deepEqual(coverage(ix), { pairs: 7, withParent: 5, byEco: [
    { eco: 'cargo', pairs: 5, withParent: 4 }, { eco: 'golang', pairs: 1, withParent: 0 }, { eco: 'npm', pairs: 1, withParent: 1 }] })
})

test('alone summary: pairs by use kind and libraries relied on alone by half their users', () => {
  assert.deepEqual(aloneSummary(ix), { pairs: 3, byKind: [1, 0, 2, 0], libs: 2, projects: 3, half: 2 })
})
