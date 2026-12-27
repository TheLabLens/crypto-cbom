import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ArticleMeta } from '../data.ts'
import { articlesFor } from './articles.ts'

const art = (slug: string, date: string, refs?: string[]): ArticleMeta =>
  ({ slug, date, title: { zh: slug, en: slug }, summary: { zh: '', en: '' }, sections: [], facts: [], ...(refs ? { refs } : {}) })

test('articles whose refs meet the page refs, newest first, at most 3', () => {
  const index = [art('a', '2026-12-01', ['quantum', 'library:x']), art('b', '2026-12-03', ['library:x']),
    art('c', '2026-12-02', ['library:x']), art('d', '2026-12-04', ['library:x']), art('e', '2026-12-05', ['builders']), art('f', '2026-12-06')]
  assert.deepEqual(articlesFor(index, ['library:x']).map(a => a.slug), ['d', 'b', 'c'])
  assert.deepEqual(articlesFor(index, ['quantum']).map(a => a.slug), ['a'])
  assert.deepEqual(articlesFor(index, ['library:y']), [])
})

test('same date: slug descending, as the index', () => {
  assert.deepEqual(articlesFor([art('a', '2026-12-01', ['x']), art('b', '2026-12-01', ['x'])], ['x']).map(a => a.slug), ['b', 'a'])
})
