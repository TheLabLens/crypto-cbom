import { access, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { preview } from 'vite'

const root = resolve(import.meta.dirname, '..')
const dist = resolve(root, 'dist')
const viewport = { width: 1440, height: 860 }

async function capture(browser, url, lang, theme) {
  const name = `home-${theme}-${lang}.png`
  const page = await browser.newPage({
    viewport, deviceScaleFactor: 2, colorScheme: theme, reducedMotion: 'reduce',
    locale: lang === 'zh' ? 'zh-CN' : 'en-US',
  })
  try {
    await page.addInitScript(value => localStorage.setItem('cbom.theme', value), theme)
    await page.goto(`${url}#/${lang}`)
    await page.locator(`html[lang|="${lang}"][data-theme="${theme}"] .home-hero`).waitFor()
    for (const section of ['sec-builders', 'sec-ethereum', 'sec-cex', 'sec-funders', 'articles']) {
      await page.getByTestId(`home-${section}`).waitFor()
    }
    await page.locator('.home-risk.home-quantum .home-measure').waitFor()
    await page.locator('.home-risk.home-ai-math .home-measure').waitFor()
    await page.locator('.home-stars canvas, .home-orbit').first().waitFor()
    if (await page.locator('.home-orbit').count()) throw new Error('HeroAtlas fell back to the orbit map')

    // The worker finishes before the camera settles. Only the idle frame draws every link.
    await page.waitForFunction(() => performance.getEntriesByName('cbom:layout:done').length > 0
      && !document.querySelector('.home-stars-progress')
      && document.querySelector('.home-stars .gl-host[data-interactive="false"][data-link-limit="all"] canvas')
      && getComputedStyle(document.querySelector('.route')).opacity === '1')
    await page.evaluate(async () => { await document.fonts.ready })

    // Frame the overview, audience links and complete hero, stopping before the rankings.
    const clip = await page.evaluate(() => {
      const top = document.querySelector('.home-overview').getBoundingClientRect().top
      const { left, right, bottom } = document.querySelector('.home-hero').getBoundingClientRect()
      const x = Math.floor(left) - 16
      const y = Math.floor(top) - 16
      return { x, y, width: Math.ceil(right) + 16 - x, height: Math.ceil(bottom) + 16 - y }
    })
    if (clip.x < 0 || clip.y < 0 || clip.x + clip.width > viewport.width || clip.y + clip.height > viewport.height) {
      throw new Error('Homepage hero no longer fits in the viewport')
    }
    await page.screenshot({ path: resolve(dist, 'previews', name), clip, animations: 'disabled' })
    console.log(`${name} (${clip.width * 2} × ${clip.height * 2})`)
  } catch (error) {
    throw new Error(`Failed to capture ${name}`, { cause: error })
  } finally {
    await page.close()
  }
}

for (const file of ['index.html', 'data/summary.json', 'data/atlas.json']) await access(resolve(dist, file))
await mkdir(resolve(dist, 'previews'), { recursive: true })
const server = await preview({ root, preview: { host: '127.0.0.1', port: 0 } })
let browser
try {
  // Use software WebGL on headless Pages runners without a GPU.
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  for (const lang of ['zh', 'en']) {
    for (const theme of ['light', 'dark']) await capture(browser, server.resolvedUrls.local[0], lang, theme)
  }
} finally {
  await browser?.close()
  await server.close()
}
