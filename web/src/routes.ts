// Page ids of the hash router (#/<lang>/<page>/<id>). Pure data, so unit tests can check link targets.
export const PAGE_IDS = [
  'board', 'atlas', 'matrix', 'flow', 'applications', 'projects', 'project', 'primitives', 'primitive', 'libraries', 'library', 'directory', 'type',
  'scores', 'single-points', 'contribute', 'ai-math', 'quantum', 'lenses', 'lens', 'onchain', 'method',
  'data', 'for', 'builders', 'ethereum', 'cex', 'funders', 'articles', 'compare', 'chains', 'wallets', 'bridges', 'defi', 'zk',
] as const
export type PageId = (typeof PAGE_IDS)[number]
