import { open, QA, BASE } from './mock.mjs'
const vp = process.argv[2] ?? 'desktop'
const P = '00000000-0000-4000-8000-000000000201', R = '00000000-0000-4000-8000-000000000301'
const { browser, page } = await open('finance@acme.example', vp, {})
await page.goto(`${BASE}/periods/${P}/runs/${R}/review?tab=exceptions`, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
await page.screenshot({ path: `${QA}/audit_b/out/review-exceptions.${vp}.png`, fullPage: false })
await page.getByRole('button', { name: 'Commit run' }).click()
await page.waitForTimeout(500)
await page.screenshot({ path: `${QA}/audit_b/out/commit-dialog.${vp}.png`, fullPage: false })
const dlg = await page.evaluate(() => { const d = document.querySelector('dialog'); const r = d.getBoundingClientRect(); return { w: r.width, h: r.height, scrollH: d.querySelector('.overflow-y-auto')?.scrollHeight, clientH: d.querySelector('.overflow-y-auto')?.clientHeight } })
console.log('dialog', JSON.stringify(dlg))
// submit without acknowledgements
await page.getByRole('button', { name: /Commit run 12,845/ }).click()
await page.waitForTimeout(500)
await page.screenshot({ path: `${QA}/audit_b/out/commit-dialog-errors.${vp}.png`, fullPage: false })
// keyboard: which element has focus after error?
console.log('focus after error:', await page.evaluate(() => document.activeElement?.tagName + ' ' + (document.activeElement?.getAttribute('role') ?? '') + ' ' + (document.activeElement?.textContent ?? '').slice(0, 60)))
// tab order inside dialog
const order = []
for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); order.push(await page.evaluate(() => (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? document.activeElement?.tagName).trim().slice(0, 40))) }
console.log('tab order:', JSON.stringify(order))
await browser.close()
