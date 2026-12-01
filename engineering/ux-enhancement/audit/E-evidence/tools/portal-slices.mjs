// usage: BASE=.. SCENARIO=.. ROUTES=.. node portal-slices.mjs <name> <path> [vp=m390] [step=640]  -> shots/portal-e/slices/<name>.<vp>.<n>.png (viewport-height slices, fixed bars where a real user sees them)
import { createRequire } from 'node:module'
import fs from 'node:fs'
const require = createRequire('/home/user/network-marketing-platform/package.json')
const { chromium } = require('@playwright/test')
const [name, path, vp = 'm390', step = '640'] = process.argv.slice(2)
const SIZES = { m390: [390, 844, true], m360: [360, 780, true], t768: [768, 1024, false], d1440: [1440, 900, false] }
const [width, height, mobile] = SIZES[vp]
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' })
const ctx = await browser.newContext({ viewport: { width, height }, storageState: JSON.parse(fs.readFileSync(process.env.STATE ?? 'state/portal-member.json', 'utf8')), isMobile: mobile, hasTouch: mobile, extraHTTPHeaders: process.env.LOCALE ? { 'accept-language': process.env.LOCALE } : {} })
if (process.env.ROUTES) { const { install } = await import(process.env.ROUTES); await install(ctx) }
const page = await ctx.newPage()
await page.goto((process.env.BASE ?? 'http://127.0.0.1:3101') + path, { waitUntil: 'networkidle' })
await page.waitForTimeout(400)
fs.mkdirSync('shots/portal-e/slices', { recursive: true })
const total = await page.evaluate(() => document.documentElement.scrollHeight)
let n = 0
for (let y = 0; y < total; y += Number(step)) {
  await page.evaluate((v) => window.scrollTo(0, v), y)
  await page.waitForTimeout(150)
  await page.screenshot({ path: `shots/portal-e/slices/${name}.${vp}.${n++}.png` })
  if (y + height >= total) break
}
console.log(name, 'total height', total, 'slices', n)
await browser.close()
