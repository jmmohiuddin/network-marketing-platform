// node audit_b/vp.mjs <email> <name> <path> <vp> [optsJson] [scrollY]  -> viewport-only screenshot + fixed-bar measure
import { open, QA, BASE } from './mock.mjs'
const [email, name, path, vp, optsJson = '{}', scrollY = '0'] = process.argv.slice(2)
const { browser, page } = await open(email, vp, JSON.parse(optsJson))
await page.goto(BASE + path, { waitUntil: 'networkidle' }); await page.waitForTimeout(600)
if (scrollY !== '0') { await page.evaluate((y) => window.scrollTo(0, Number(y)), scrollY); await page.waitForTimeout(300) }
await page.screenshot({ path: `${QA}/audit_b/out/${name}.${vp}.png` })
const bar = await page.evaluate(() => { const b = document.querySelector('section[aria-label=Approval]'); if (!b) return null; const r = b.getBoundingClientRect(); return { h: Math.round(r.height), w: Math.round(r.width), vh: innerHeight, pct: Math.round(100 * r.height / innerHeight) } })
console.log(name, vp, 'approval bar', JSON.stringify(bar))
await browser.close()
