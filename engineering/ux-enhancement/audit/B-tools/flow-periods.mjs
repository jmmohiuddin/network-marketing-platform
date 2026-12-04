import { open, QA, BASE, ID } from './mock.mjs'
const email = process.argv[2] ?? 'analyst@acme.example', vp = process.argv[3] ?? 'desktop'
const { browser, page } = await open(email, vp, {})
await page.goto(`${BASE}/periods?calendar=${ID.calNL}`, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
// count tab stops until the row of the target period's Open review
let n = 0, found = null
for (let i = 0; i < 80; i++) {
  await page.keyboard.press('Tab'); n++
  const d = await page.evaluate(() => { const a = document.activeElement; return (a?.getAttribute('aria-label') ?? a?.textContent ?? '').trim().slice(0, 50) + ' <' + a?.tagName + '>' })
  if (/Open review of Nov/.test(d)) { found = d; break }
}
console.log(email, vp, 'tab stops from top to "Open review of Nov": ', n, found)
// sidebar+header stops
const total = await page.evaluate(() => document.querySelectorAll('a[href],button:not([disabled]),input,select,textarea,[tabindex="0"]').length)
console.log('focusable total on page:', total)
// open kebab on the target row
const kebab = page.getByRole('button', { name: /More actions for Nov/ })
if (await kebab.count()) {
  await kebab.click(); await page.waitForTimeout(300)
  await page.screenshot({ path: `${QA}/audit_b/out/periods-kebab.${vp}.png`, clip: { x: 0, y: 400, width: Math.min(1440, page.viewportSize().width), height: 600 } })
  console.log('menu items:', await page.evaluate(() => [...document.querySelectorAll('[role=menuitem]')].map((x) => x.textContent.trim())))
}
// target-size audit within table
const small = await page.evaluate(() => [...document.querySelectorAll('main a, main button, main [role=tab], main input, main select')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 24 || r.width < 24) }).map((el) => (el.getAttribute('aria-label') ?? el.textContent).trim().slice(0, 30) + ' ' + Math.round(el.getBoundingClientRect().width) + 'x' + Math.round(el.getBoundingClientRect().height)))
console.log('small targets in main:', JSON.stringify(small))
const heights = await page.evaluate(() => ({ btnSm: [...document.querySelectorAll('main button, main a')].slice(0, 60).map((e) => Math.round(e.getBoundingClientRect().height)).filter((h) => h > 0 && h < 44).length }))
console.log(JSON.stringify(heights))
await browser.close()
