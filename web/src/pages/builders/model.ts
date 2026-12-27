// Shared state of the builders section (v6 design-1 §4.5).
import type { Indexed, Library, LibVersions } from '../../data'
import { chainsTo, KINDS, type DepIndex, type Kind } from '../../lib/deps'

export interface Model {
  idx: Indexed
  libById: Map<string, Library>
  ix: DepIndex
  isCrypto: (id: string) => boolean
  versions?: LibVersions
  versionsFailed: boolean
}

export const kindKey = (k: Kind) => `bld.kind.${KINDS[k]}`
/** Raw repo_lib_deps.dep_type values behind each kind (expert mode). */
export const KIND_RAW = ['direct', 'submodule / vendored', 'transitive', 'unresolved'] as const
export const KIND_COLOR = ['var(--ev-dep)', 'var(--ev-path)', 'var(--ev-search)', 'var(--line-strong)'] as const

/** Lazily computed chains of one library, keyed by project index (only visible rows pay for the search). */
export function chainCache(ix: DepIndex, lib: number) {
  const cache = new Map<number, ReturnType<typeof chainsTo>>()
  return (project: number) => {
    let c = cache.get(project)
    if (!c) cache.set(project, c = chainsTo(ix, lib, project))
    return c
  }
}

/** Distinct values in first-seen order. */
export const uniq = <T,>(xs: T[]) => [...new Set(xs)]
