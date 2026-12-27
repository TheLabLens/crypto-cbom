import assert from 'node:assert/strict'
import { test } from 'node:test'
import { outline, parseHref, parseInline, parseMarkdown } from './md.ts'

test('block types: headings, paragraphs, lists, quotes and tables', () => {
  const blocks = parseMarkdown([
    '## Title', '', 'First line', 'second line.', '', '### Sub', '- one', '- two', '  continued', '',
    '1. a', '2. b', '', '> quoted', '>', '> second', '', '| A | B |', '|---|--:|', '| x | 1 |', '| y | 2 |',
  ].join('\n'))
  assert.deepEqual(blocks.map(b => b.type), ['h2', 'p', 'h3', 'ul', 'ol', 'quote', 'table'])
  assert.deepEqual(blocks[1], { type: 'p', children: [{ t: 'text', text: 'First line second line.' }] })
  const ul = blocks[3] as Extract<typeof blocks[number], { type: 'ul' }>
  assert.deepEqual(ul.items.map(i => i[0]), [{ t: 'text', text: 'one' }, { t: 'text', text: 'two continued' }])
  const quote = blocks[5] as Extract<typeof blocks[number], { type: 'quote' }>
  assert.equal(quote.paragraphs.length, 2)
  const table = blocks[6] as Extract<typeof blocks[number], { type: 'table' }>
  assert.deepEqual(table.align, [null, 'right'])
  assert.equal(table.rows.length, 2)
})

test('CJK lines join without a space', () => {
  const [p] = parseMarkdown('第一行\n第二行')
  assert.deepEqual(p, { type: 'p', children: [{ t: 'text', text: '第一行第二行' }] })
})

test('nested inline markup, code and entities', () => {
  assert.deepEqual(parseInline('a **b *c* d** `d*e` [[algo:kzg|KZG]] end'), [
    { t: 'text', text: 'a ' },
    { t: 'strong', children: [{ t: 'text', text: 'b ' }, { t: 'em', children: [{ t: 'text', text: 'c' }] }, { t: 'text', text: ' d' }] },
    { t: 'text', text: ' ' },
    { t: 'code', text: 'd*e' },
    { t: 'text', text: ' ' },
    { t: 'entity', kind: 'algo', id: 'kzg', text: 'KZG' },
    { t: 'text', text: ' end' },
  ])
})

test('site and https links; other schemes are plain text', () => {
  assert.deepEqual(parseHref('site:builders?tab=impact&lib=pkg%3Acargo%2Fblst'),
    { kind: 'site', page: 'builders', id: '', query: { tab: 'impact', lib: 'pkg:cargo/blst' } })
  assert.deepEqual(parseHref('site:project/ethereum'), { kind: 'site', page: 'project', id: 'ethereum', query: undefined })
  assert.deepEqual(parseHref('https://vitalik.eth.limo/'), { kind: 'url', url: 'https://vitalik.eth.limo/' })
  assert.equal(parseHref('javascript:alert(1)'), null)
  assert.equal(parseHref('http://example.com'), null)
  const [link] = parseInline('[**29** projects](site:ethereum?tab=groups)')
  assert.equal(link.t, 'link')
  assert.deepEqual(link.t === 'link' && link.children[0], { t: 'strong', children: [{ t: 'text', text: '29' }] })
  const bad = parseInline('[x](javascript:void)')
  assert.deepEqual(bad, [{ t: 'text', text: 'x' }])
})

test('raw HTML stays text and escaped pipes stay in their cell', () => {
  const [p] = parseMarkdown('<script>alert(1)</script>')
  assert.deepEqual(p, { type: 'p', children: [{ t: 'text', text: '<script>alert(1)</script>' }] })
  const [table] = parseMarkdown('| a | b |\n|---|---|\n| x \\| y | z |')
  assert.ok(table.type === 'table')
  assert.deepEqual(table.type === 'table' && table.rows[0].map(c => c[0]), [{ t: 'text', text: 'x | y' }, { t: 'text', text: 'z' }])
})

test('outline lists h2 headings with their block index and plain text', () => {
  const blocks = parseMarkdown('## One\n\ntext\n\n### Sub\n\n## Two *em* `code`\n\n## [Three](site:board)\n')
  assert.deepEqual(outline(blocks), [{ index: 0, text: 'One' }, { index: 3, text: 'Two em code' }, { index: 4, text: 'Three' }])
  assert.deepEqual(outline(parseMarkdown('just text')), [])
})
