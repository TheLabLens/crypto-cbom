import { test, expect } from '@playwright/test'
import { SHORTCUTS } from '../src/nav'

const url = process.env.ATLAS_URL || 'http://127.0.0.1:5187/'
test.use({ launchOptions: { executablePath: process.env.CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader'] } })

test('board separates institutions in both views and opens the selected report', async ({ page, request }) => {
  const { projects } = await (await request.get(url + 'data/summary.json')).json()
  const open = projects.filter((p: { category: string }) => !['CEX', 'Custody'].includes(p.category))
  await page.goto(url + '#/zh/board')
  const tiles = page.locator('.bd-tile')
  await expect(tiles).toHaveCount(open.length)
  for (const path of ['chains?tab=L1', 'chains?tab=L2', 'wallets', 'bridges', 'defi', 'zk?tab=framework', 'zk?tab=privacy']) {
    await expect(page.locator(`a.bd-cat-name[href="#/zh/${path}"]`)).toBeVisible()
  }
  await page.locator('a.bd-cat-name[href="#/zh/chains?tab=L2"]').click()
  await expect(page.locator('main h1')).toHaveText('链')
  await expect(page).toHaveURL(/chains\?tab=L2$/)
  await page.goBack()
  await page.locator('.bd-toolbar [role=switch]').click()
  await expect(tiles.locator('.metric-ticks')).toHaveCount(projects.length)
  await page.getByRole('button', { name: '按风险等级' }).click()
  await expect(page.locator('.bd-closed-title ~ .bd-cat-box .bd-tile')).toHaveCount(projects.length - open.length)
  await tiles.filter({ hasText: 'Binance' }).click()
  const panel = page.getByTestId('board-inspector')
  await expect(panel.locator('.metric-grade')).toBeVisible()
  await expect(panel.locator('.metric-bars > span')).toHaveCount(4)
  await expect(panel.locator('.metric-ticks')).toBeVisible()
  await expect(panel.locator('.btn.primary')).toHaveAttribute('href', '#/zh/project/binance')
  const analysis = page.locator('.bd-analysis')
  for (const [i, value] of ['math', 'shor', 'pqc', 'gap'].entries()) {
    await analysis.getByRole('tab').nth(i).click()
    await expect(analysis.getByRole('tabpanel').locator('h3')).toBeVisible()
    expect(new URLSearchParams(page.url().split('?')[1]).get('tab') ?? 'math').toEqual(value)
  }
  await analysis.getByRole('searchbox').fill('aave-v3')
  await analysis.locator('tbody button').first().click()
  await expect(page).toHaveURL(/focus=aave-v3/)
  await panel.locator('.btn.primary').click()
  await expect(page.locator('.rc-top')).toContainText('Aave V3')
})

test('ZK tabs match the exported project categories', async ({ page, request }) => {
  const { projects } = await (await request.get(url + 'data/summary.json')).json()
  const count = (category: string) => projects.filter((p: { category: string }) => p.category === category).length
  const table = page.getByTestId('zk-projects')
  await page.goto(url + '#/zh/zk?tab=privacy')
  await expect(table).toHaveAttribute('aria-rowcount', String(count('Privacy')))
  await expect(table.getByRole('link', { name: 'Privacy Boost', exact: true })).toBeVisible()
  await page.locator('.track-page .k-seg-item').filter({ hasText: '零知识证明' }).click()
  await expect(page).toHaveURL(/zk\?tab=framework$/)
  await expect(table).toHaveAttribute('aria-rowcount', String(count('ZK')))
  await expect(table.getByRole('link', { name: 'Privacy Boost', exact: true })).toHaveCount(0)
  await page.locator('.track-page .k-seg-item').filter({ hasText: '全部' }).click()
  await expect(table).toHaveAttribute('aria-rowcount', String(count('ZK') + count('Privacy')))
})

test('terms, related links and the guide share one method page', async ({ page }) => {
  await page.goto(url + '#/zh/method')
  const term = page.locator('a.term[href$="term=planning-likelihood"]')
  await term.hover()
  await expect(page.locator('.k-tip .term-tip').first()).toContainText('规划可能性')
  await term.click()
  await expect(page).toHaveURL(/method\?tab=glossary&term=planning-likelihood$/)
  await expect(page.locator('.gl-detail h3')).toHaveText('规划可能性')
  await page.locator('.split-toolbar input').fill('planning-likelihood')
  await page.locator('.gl-detail .term').first().click()
  await expect(page.locator('.split-row.selected')).toHaveAttribute('data-key', 'risk-points')
  await page.getByRole('tab', { name: '新手看懂报告' }).click()
  await expect(page).toHaveURL(/method\?tab=guide$/)
  await page.locator('.guide-step').last().click()
  await expect(page.locator('.guide-nav a')).toHaveAttribute('href', '#/zh/project/ethereum')
  await page.getByRole('tab', { name: '评分与证据方法' }).click()
  await expect(page.locator('#constants')).toBeVisible()
  await expect(page).toHaveURL(/method\?tab=method$/)
})

test('legacy URLs, query precedence and inline glossary on phones', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(url + '#/en/guide')
  await expect(page).toHaveURL(/en\/method\?tab=guide$/)
  await expect(page.locator('.guide-step')).toHaveCount(5)
  for (const path of ['glossary/pqc', 'glossary?term=pqc', 'method?tab=guide&term=pqc', 'method?term=pqc']) {
    await page.goto(url + '#/en/' + path)
    await expect(page).toHaveURL(/en\/method\?tab=glossary&term=pqc$/)
    await expect(page.locator('.split-row[data-key="pqc"] + .split-detail')).toBeInViewport()
  }
  await page.goto(url + '#/en/glossary')
  await expect(page).toHaveURL(/en\/method\?tab=glossary$/)
  await expect(page.locator('.split-toolbar input')).toBeVisible()
})

test('command palette exposes current shortcuts and off-menu entities', async ({ page }) => {
  await page.goto(url + '#/zh/board')
  await page.locator('.bd-toolbar').waitFor()
  await page.keyboard.press('Meta+k')
  const dialog = page.locator('.cmdk')
  const shortcuts = dialog.locator('[cmdk-group]').first().locator('[cmdk-item]')
  await expect(shortcuts).toHaveCount(SHORTCUTS.length)
  for (const label of ['主界面', '看板', '文章', '全部身份路径', '链', '钱包', '跨链桥', '密码学库', '自由探索星图', '方法与术语']) {
    await expect(shortcuts.getByText(label, { exact: true })).toBeVisible()
  }
  for (const q of ['风险看板', 'Risk Board']) {
    await dialog.locator('input').fill(q)
    await expect(shortcuts.getByText('看板', { exact: true })).toBeVisible()
  }
  for (const q of ['alchemy', 'binance', 'fireblocks', 'dilithium', 'pkg:cargo/aes-siv']) {
    await dialog.locator('input').fill(q)
    await expect(dialog.locator(`[cmdk-item][data-value$=" ${q}"]`).first()).toBeVisible()
  }
  await dialog.locator('[cmdk-item][data-value$=" pkg:cargo/aes-siv"]').click()
  await expect(page.locator('main h1')).toContainText('aes-siv')
})

test('tools keep the header, link to reports and leave the footer to documents', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  const checkTool = async (selector: string) => {
    await expect(page.locator(selector).first()).toBeVisible()
    await expect(page.locator('header.header')).toBeVisible()
    await expect(page.locator('footer.footer')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  await page.goto(url + '#/en/flow')
  await checkTool('.page-head a[href="#/en/matrix"]')
  await page.locator('.page-head a[href="#/en/matrix"]').click()
  await checkTool('.matrix-scroll')
  await page.locator('.matrix-bar a[href="#/en/flow"]').click()
  await expect(page.locator('.page-head a[href="#/en/atlas"]')).toBeVisible()
  await page.goto(url + '#/en/compare?ids=ethereum,bitcoin')
  await checkTool('.compare-page a[href="#/en/project/ethereum"]')
  await page.goto(url + '#/en/atlas?focus=project:ethereum')
  await checkTool('.atlas-drawer a[href="#/en/project/ethereum"]')
  await page.locator('.atlas-drawer .btn.primary').click()
  await expect(page.locator('.rc-top')).toContainText('Ethereum')
  await page.goto(url + '#/en/applications')
  await checkTool('.ap-code')
  await page.goto(url + '#/en/data')
  await expect(page.locator('#files a[href^="./data/"]')).toHaveCount(7)
  await expect(page.locator('.footer')).toBeVisible()
  await page.locator('main a[href="#/en/contribute"]').click()
  for (const kind of ['project', 'dependency', 'security', 'mapping']) {
    await expect(page.locator(`main a[href$="template=intake-${kind}.yml"]`).first()).toBeVisible()
  }
  await page.locator('main a[href="#/en/data"]').click()
  await expect(page.locator('#mcp')).toBeVisible()
  expect(errors).toEqual([])
})
