// Writes the trimmed fixtures used by the unit tests in src/lib and src/audiences.test.ts.
// Run from web/ after `cbom export site`, and again whenever AUDIENCES or the risk-tag keys change:
//   node --experimental-strip-types scripts/summary-fixture.mts
// summary-small.json: every CEX, Custody and L2 project, every project named by AUDIENCES (examples and step
// targets), all algorithms, the grading block, the taxonomy and the single points that touch those projects.
// libs-small.json: libraries used by those projects plus every library named by AUDIENCES.
import fs from 'node:fs'
import path from 'node:path'
import { AUDIENCES } from '../src/audiences.ts'
import type { Library, Summary } from '../src/data.ts'

const DATA = path.resolve(import.meta.dirname, '../public/data')
const OUT = path.resolve(import.meta.dirname, '../src/lib/__fixtures__')
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'))

const summary = read('summary.json') as Summary
const libs = read('libs.json') as Library[]
const named = { project: new Set<string>(), library: new Set<string>(), primitive: new Set<string>() }
for (const a of AUDIENCES) {
  for (const e of a.examples) named[e.kind].add(e.id)
  for (const s of a.steps) if (s.to.id && (s.to.page === 'project' || s.to.page === 'library' || s.to.page === 'primitive')) named[s.to.page].add(s.to.id)
}
const projects = summary.projects.filter((p) => ['CEX', 'Custody', 'L2'].includes(p.category) || named.project.has(p.id))
const ids = new Set(projects.map((p) => p.id))
const small: Summary = {
  ...summary,
  projects,
  lenses: [],
  single_points: summary.single_points.filter((s) => s.projects.some((p) => ids.has(p))),
}
// Project lists are trimmed to the fixture projects (named libraries keep theirs) to keep the file small.
const smallLibs = libs.filter((l) => named.library.has(l.id) || l.projects.some((p) => ids.has(p)) || l.nonprod.some((p) => ids.has(p)))
  .map((l) => named.library.has(l.id) ? l : { ...l, projects: l.projects.filter((p) => ids.has(p)), nonprod: l.nonprod.filter((p) => ids.has(p)) })
fs.mkdirSync(OUT, { recursive: true })
fs.writeFileSync(path.join(OUT, 'summary-small.json'), JSON.stringify(small))
fs.writeFileSync(path.join(OUT, 'libs-small.json'), JSON.stringify(smallLibs))
console.log(`summary-small.json: ${projects.length} projects, ${small.algorithms.length} algorithms; libs-small.json: ${smallLibs.length} libraries`)
