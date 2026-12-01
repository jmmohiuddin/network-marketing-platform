// usage: node audit_b/axe.mjs <email> <path> [vp]
import { createRequire } from 'node:module'
import fs from 'node:fs'
const require = createRequire('/home/user/network-marketing-platform/package.json')
const { chromium } = require('@playwright/test')
const axeSrc = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
const [email, path, vp = 'desktop'] = process.argv.slice(2)
const sizes = { desktop: [1440, 900], tablet: [768, 1024], mobile: [390, 844] }
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' })
const ctx = await browser.newContext({ viewport: { width: sizes[vp][0], height: sizes[vp][1] }, storageState: JSON.parse(fs.readFileSync(`state/${email}.json`, 'utf8')) })
const page = await ctx.newPage()
await page.goto('http://127.0.0.1:3100' + path, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
await page.addScriptTag({ content: axeSrc })
const res = await page.evaluate(async () => {
  const r = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })
  return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map((n) => ({ target: n.target.join(' '), html: n.html.slice(0, 160), msg: (n.any[0] ?? n.all[0] ?? n.none[0])?.message?.slice(0, 220) })) }))
})
for (const v of res) {
  console.log(`## ${v.id} (${v.impact}) x${v.nodes.length}: ${v.help}`)
  const seen = new Map()
  for (const n of v.nodes) { const k = n.msg + ' | ' + n.html.replace(/>.*$/, '>'); seen.set(k, (seen.get(k) ?? 0) + 1) }
  for (const [k, c] of [...seen].slice(0, 12)) console.log(`  ${c}x ${k}`)
}
await browser.close()
