import { open, QA, BASE, ID } from './mock.mjs'
const { browser, page } = await open('finance@acme.example', 'desktop', { mock: false })
await page.route('**/v1/payout-batches**', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Something went wrong.', details: null, request_id: 'req-123' } }) }))
await page.route('**/v1/payout-reconciliation/summary', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Something went wrong.', details: null, request_id: 'req-124' } }) }))
await page.goto(BASE + '/payouts', { waitUntil: 'networkidle' }); await page.waitForTimeout(600)
await page.screenshot({ path: `${QA}/audit_b/out/payouts-error.desktop.png` })
console.log('alerts:', await page.evaluate(() => [...document.querySelectorAll('[role=alert]')].map((a) => a.textContent.trim().slice(0, 140))))
await browser.close()
