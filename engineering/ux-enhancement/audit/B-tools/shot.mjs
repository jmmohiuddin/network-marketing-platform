// node audit_b/shot.mjs <email> <name> <path> [vps=desktop,mobile] [optsJson] [mock=1]
import { open, QA, BASE, VPS } from './mock.mjs'
import fs from 'node:fs'
const [email, name, path, vps = 'desktop,mobile', optsJson = '{}', mock = '1'] = process.argv.slice(2)
const opts = { ...JSON.parse(optsJson), mock: mock === '1' }
fs.mkdirSync(`${QA}/audit_b/out`, { recursive: true })
for (const vp of vps.split(',')) {
  const { browser, page } = await open(email, vp, opts)
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)) })
  page.on('pageerror', (e) => errors.push('pageerror ' + String(e).slice(0, 160)))
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${QA}/audit_b/out/${name}.${vp}.png`, fullPage: true })
  const m = await page.evaluate(() => ({ h: document.documentElement.scrollHeight, ox: document.documentElement.scrollWidth - document.documentElement.clientWidth, h1: [...document.querySelectorAll('h1')].map((x) => x.textContent), url: location.pathname + location.search }))
  console.log(name, vp, JSON.stringify(m), errors.length ? 'ERR ' + errors.join(' | ') : '')
  await browser.close()
}
