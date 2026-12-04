import { createRequire } from 'node:module'
import fs from 'node:fs'
const require = createRequire('/home/user/network-marketing-platform/package.json')
const { chromium } = require('@playwright/test')
const { install } = await import(new URL('./portal-install.mjs', import.meta.url).href)
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' })
const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, storageState: JSON.parse(fs.readFileSync('state/portal-member.json', 'utf8')) })
await install(ctx)
// measure the real font transfer and time-to-icons on a throttled line (CDP): ~1.6 Mbit/s, 150 ms RTT
const page = await ctx.newPage()
const cdp = await ctx.newCDPSession(page)
await cdp.send('Network.enable')
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 })
const bytes = new Map()
page.on('response', async (r) => { const u = r.url(); if (/woff2|\.js|\.css/.test(u)) { try { bytes.set(u.split('/').pop(), (await r.body()).length) } catch {} } })
const t0 = Date.now()
await page.goto('http://127.0.0.1:3101/portal', { waitUntil: 'domcontentloaded' })
const stamps = []
for (const ms of [1000, 3000, 6000, 12000, 25000]) {
  await page.waitForTimeout(ms - (Date.now() - t0) > 0 ? ms - (Date.now() - t0) : 0)
  const st = await page.evaluate(() => ({ fontsLoaded: [...document.fonts].filter((f) => f.family.includes('Material')).map((f) => f.status), navLabels: [...document.querySelectorAll('nav a span[aria-hidden]')].slice(0, 2).map((e) => { const r = e.getBoundingClientRect(); return `${e.textContent}:${Math.round(r.width)}px` }) }))
  stamps.push({ at: Date.now() - t0, ...st })
  await page.screenshot({ path: `shots/portal-e/flows/slowline-${ms}ms.m360.png` })
}
console.log(JSON.stringify(stamps, null, 1))
console.log('bytes', JSON.stringify([...bytes].filter(([k]) => k.includes('woff2'))))
await browser.close()
