// usage: node portal-axe.mjs <path>  (BASE, SCENARIO, ROUTES env) -> prints axe violations with failure summaries
import { createRequire } from 'node:module'
import fs from 'node:fs'
const require = createRequire('/home/user/network-marketing-platform/package.json')
const { chromium } = require('@playwright/test')
const axeSrc = fs.readFileSync(new URL('./node_modules/axe-core/axe.min.js', import.meta.url), 'utf8')
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, storageState: JSON.parse(fs.readFileSync('state/portal-member.json', 'utf8')) })
if (process.env.ROUTES) { const { install } = await import(process.env.ROUTES); await install(ctx) }
const page = await ctx.newPage()
for (const p of process.argv.slice(2)) {
  await page.goto((process.env.BASE ?? 'http://127.0.0.1:3101') + p, { waitUntil: 'networkidle' })
  await page.addScriptTag({ content: axeSrc })
  const r = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => ({ html: n.html.slice(0, 160), msg: n.any[0]?.message?.slice(0, 200) })) })))
  console.log(p, JSON.stringify(r, null, 1))
}
await browser.close()
