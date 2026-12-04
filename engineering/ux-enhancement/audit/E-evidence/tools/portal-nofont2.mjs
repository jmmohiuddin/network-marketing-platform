import { createRequire } from 'node:module'
import fs from 'node:fs'
const require = createRequire('/home/user/network-marketing-platform/package.json')
const { chromium } = require('@playwright/test')
const { install } = await import(new URL('./portal-install.mjs', import.meta.url).href)
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' })
const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, storageState: JSON.parse(fs.readFileSync('state/portal-member.json', 'utf8')) })
await install(ctx)
await ctx.route('**/material-symbols-outlined*.woff2', (r) => r.abort())
const page = await ctx.newPage()
await page.goto('http://127.0.0.1:3101/portal', { waitUntil: 'load' })
await page.waitForTimeout(3500)
await page.screenshot({ path: 'shots/portal-e/flows/icon-font-missing.m360.png', timeout: 60000 })
await browser.close()
