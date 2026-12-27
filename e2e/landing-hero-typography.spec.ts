import { expect, test, type Page } from '@playwright/test'

// Hero title typography (two lines, one size, Arabic leading 1.5) and the
// green WhatsApp CTAs (hero + calculator side card) — rendered in a real browser at the agreed widths, in
// Arabic (RTL) and English (LTR). API calls are answered locally; the
// WhatsApp link is intercepted so no real chat is ever opened.

const WIDTHS = [1920, 1440, 1280, 1024, 768, 430, 390, 375, 320]
// Narrowest phones: a balanced three-line title at a readable size instead of shrinking further.
const THREE_LINES_OK: Record<'ar' | 'en', number[]> = { ar: [320], en: [320] }
// Line height (÷ font size): Arabic 1.5 everywhere; English 1.2 desktop, 1.25 phones.
const LEADING: Record<'ar' | 'en', [number, number]> = { ar: [1.49, 1.51], en: [1.19, 1.26] }

async function open(page: Page, lang: 'ar' | 'en', width: number, motion: 'reduce' | 'no-preference' = 'reduce') {
  await page.emulateMedia({ reducedMotion: motion })
  await page.route(/\/api\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true,"data":[]}' }))
  await page.addInitScript((l) => { try { localStorage.setItem('shippec_lang', l) } catch { /* ignore */ } }, lang)
  await page.setViewportSize({ width, height: width < 768 ? 860 : 1000 })
  await page.goto('/')
  await page.locator('#hero-title').waitFor()
  await page.evaluate(() => document.fonts.ready)
}

async function titleMetrics(page: Page) {
  return page.evaluate(() => {
    const h1 = document.getElementById('hero-title')!
    const cs = getComputedStyle(h1)
    const lh = parseFloat(cs.lineHeight)
    const fs = parseFloat(cs.fontSize)
    const lines = Array.from(h1.querySelectorAll(':scope > span')).map((s) => ({
      fontSize: parseFloat(getComputedStyle(s).fontSize),
      rows: Math.round(s.getBoundingClientRect().height / lh),
    }))
    const r = h1.getBoundingClientRect()
    return {
      fs, ratio: lh / fs, lines, totalRows: Math.round(r.height / lh),
      inside: r.left >= 0 && r.right <= window.innerWidth,
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
    }
  })
}

for (const lang of ['ar', 'en'] as const) {
  test(`hero title (${lang}): two lines of one size wherever the width allows, never clipped`, async ({ page }) => {
    for (const w of WIDTHS) {
      await open(page, lang, w)
      const m = await titleMetrics(page)
      const where = `${lang} @${w}px`
      expect(m.lines, where).toHaveLength(2)
      expect(m.lines[0].fontSize, `${where}: both lines share one size`).toBe(m.lines[1].fontSize)
      if (THREE_LINES_OK[lang].includes(w)) {
        expect(m.totalRows, where).toBeLessThanOrEqual(3)
        expect(m.fs, `${where}: readable fallback size`).toBeGreaterThanOrEqual(28)
      } else {
        expect(m.lines.map((l) => l.rows), `${where}: each line on one line`).toEqual([1, 1])
        expect(m.totalRows, `${where}: two lines`).toBe(2)
        expect(m.fs, `${where}: not shrunk below a readable size`).toBeGreaterThanOrEqual(26)
      }
      expect(m.ratio, `${where}: line height`).toBeGreaterThanOrEqual(LEADING[lang][0])
      expect(m.ratio, `${where}: line height`).toBeLessThanOrEqual(LEADING[lang][1])
      expect(m.inside, `${where}: inside the viewport`).toBe(true)
      expect(m.overflowX, `${where}: no horizontal scroll`).toBe(false)
    }
  })
}

test('desktop title keeps a strong size and the WhatsApp CTA sits beside the primary CTA', async ({ page }) => {
  for (const lang of ['ar', 'en'] as const) {
    await open(page, lang, 1440)
    const m = await titleMetrics(page)
    expect(m.fs).toBeGreaterThanOrEqual(50)
    const [p, w] = await Promise.all([page.getByTestId('hero-primary-cta').boundingBox(), page.getByTestId('hero-whatsapp-cta').boundingBox()])
    expect(Math.abs(p!.y - w!.y)).toBeLessThan(2)
    expect(w!.height).toBe(p!.height)
  }
})

test('WhatsApp CTA: green, same link and new-tab behaviour, motion off for reduced-motion users', async ({ page, context }) => {
  await open(page, 'ar', 1440)
  const wa = page.getByTestId('hero-whatsapp-cta')
  const style = await wa.evaluate((el) => ({
    face: getComputedStyle(el, '::after').backgroundImage,
    pulse: getComputedStyle(el, '::before').animationName,
    color: getComputedStyle(el).color,
  }))
  expect(style.face).toContain('linear-gradient')
  expect(style.face).toMatch(/rgb\(18, 140, 74\)/)
  expect(style.color).toBe('rgb(255, 255, 255)')
  expect(style.pulse).toBe('none') // prefers-reduced-motion: reduce
  await wa.hover()
  expect(await wa.evaluate((el) => getComputedStyle(el).transform)).toBe('none')

  await context.route(/wa\.me|whatsapp\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/plain', body: 'intercepted' }))
  const [popup] = await Promise.all([page.waitForEvent('popup'), wa.click()])
  expect(popup.url()).toMatch(/^https:\/\/wa\.me\//)
  expect(popup.url()).toBe(await wa.getAttribute('href'))
})

test('Arabic title split: white "شحن دولي من وإلى", light-blue "السعودية بأسعار تنافسية"', async ({ page }) => {
  await open(page, 'ar', 1440)
  const lines = page.locator('#hero-title > span')
  await expect(lines.nth(0)).toHaveText('شحن دولي من وإلى')
  await expect(lines.nth(1)).toHaveText('السعودية بأسعار تنافسية')
  await expect(lines.nth(0)).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(lines.nth(1)).toHaveCSS('color', 'rgb(74, 163, 255)')
})

test('calculator side card: the WhatsApp button is the same green CTA with the same link', async ({ page, context }) => {
  for (const w of [1440, 390]) {
    await open(page, 'ar', w)
    const btn = page.getByTestId('side-whatsapp-cta')
    await btn.scrollIntoViewIfNeeded()
    await expect(btn).toHaveText('كلّمنا على واتساب')
    await expect(btn).toHaveCSS('color', 'rgb(255, 255, 255)')
    expect(await btn.evaluate((el) => getComputedStyle(el, '::after').backgroundImage)).toMatch(/linear-gradient.*rgb\(18, 140, 74\)/)
    expect(await btn.getAttribute('href')).toBe(await page.getByTestId('hero-whatsapp-cta').getAttribute('href'))
  }
  await context.route(/wa\.me|whatsapp\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/plain', body: 'intercepted' }))
  const [popup] = await Promise.all([page.waitForEvent('popup'), page.getByTestId('side-whatsapp-cta').click()])
  expect(popup.url()).toMatch(/^https:\/\/wa\.me\//)
})

test.describe('with motion', () => {
  test('WhatsApp CTA pulses softly, lifts on hover and pauses the pulse while hovered', async ({ page }) => {
    await open(page, 'en', 1440, 'no-preference')
    const wa = page.getByTestId('hero-whatsapp-cta')
    expect(await wa.evaluate((el) => getComputedStyle(el, '::before').animationName)).toBe('shp-wa-pulse')
    expect(await wa.evaluate((el) => getComputedStyle(el, '::before').animationIterationCount)).toBe('infinite')
    await wa.hover()
    await expect.poll(() => wa.evaluate((el) => getComputedStyle(el).transform)).toBe('matrix(1, 0, 0, 1, 0, -3)')
    expect(await wa.evaluate((el) => getComputedStyle(el, '::before').animationName)).toBe('none') // pulse pauses on hover
  })
})
