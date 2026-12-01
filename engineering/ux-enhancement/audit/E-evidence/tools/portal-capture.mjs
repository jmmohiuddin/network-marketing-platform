// usage: BASE=http://127.0.0.1:3100 PHASE=real node portal-capture.mjs <label> <path> [<path>...]
// Area E (portal) capture: portal-member storage state, 4 viewports, full-page + first-screen shots, 44 px target audit, axe.
// Output: shots/portal-e/<PHASE>/<slug>.<vp>[.fold].png, reports/portal-e-<PHASE>-<label>.json
import { createRequire } from 'node:module'
import fs from 'node:fs'
const require = createRequire('/home/user/network-marketing-platform/package.json')
const { chromium } = require('@playwright/test')
const axeSrc = fs.readFileSync(new URL('./node_modules/axe-core/axe.min.js', import.meta.url), 'utf8')
const [label, ...paths] = process.argv.slice(2)
const BASE = process.env.BASE ?? 'http://127.0.0.1:3100'
const PHASE = process.env.PHASE ?? 'real'
const LOCALE = process.env.LOCALE // e.g. de -> Accept-Language header
const STATE = process.env.STATE ?? 'state/portal-member.json'
const ALL = [['m390', 390, 844, true], ['m360', 360, 780, true], ['t768', 768, 1024, false], ['d1440', 1440, 900, false]]
const only = (process.env.VPS ?? '').split(',').filter(Boolean)
const VPS = ALL.filter(([n]) => only.length === 0 || only.includes(n))
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' })
const state = JSON.parse(fs.readFileSync(STATE, 'utf8'))
const out = []
const dir = `shots/portal-e/${PHASE}`
fs.mkdirSync(dir, { recursive: true })
for (const [vp, width, height, mobile] of VPS) {
  const ctx = await browser.newContext({ viewport: { width, height }, storageState: state, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, extraHTTPHeaders: LOCALE ? { 'accept-language': LOCALE } : {} })
  if (process.env.ROUTES) { const { install } = await import(process.env.ROUTES); await install(ctx) }
  const page = await ctx.newPage()
  for (const p of paths) {
    const errors = []
    page.removeAllListeners('console'); page.removeAllListeners('pageerror')
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })
    page.on('pageerror', (e) => errors.push('pageerror: ' + String(e).slice(0, 200)))
    const slug = (p.replace(/[0-9a-f]{8}-[0-9a-f-]{23}([0-9a-f]{4})/g, 'id$1').replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'home') + (LOCALE ? `.${LOCALE}` : '')
    let res
    try { res = await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 30000 }) } catch (e) { out.push({ path: p, vp, error: String(e).slice(0, 150) }); continue }
    await page.waitForTimeout(500)
    await page.screenshot({ path: `${dir}/${slug}.${vp}.fold.png`, fullPage: false })
    await page.screenshot({ path: `${dir}/${slug}.${vp}.png`, fullPage: true })
    await page.addScriptTag({ content: axeSrc })
    const metrics = await page.evaluate(async () => {
      const doc = document.documentElement
      const axe = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })
      const sel = 'a,button,input,select,textarea,[role=button],[role=tab],[role=radio],[role=switch],summary'
      const label = (el) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('name') || el.id || '').trim().replace(/\s+/g, ' ').slice(0, 40)
      const targets = [...document.querySelectorAll(sel)].map((el) => { const r = el.getBoundingClientRect(); return { tag: el.tagName.toLowerCase() + (el.type ? `[${el.type}]` : ''), label: label(el), w: Math.round(r.width), h: Math.round(r.height), visible: r.width > 0 && r.height > 0, sr: el.classList.contains('sr-only') } }).filter((t) => t.visible && !t.sr)
      const under44 = targets.filter((t) => t.h < 44 || t.w < 44)
      const under24 = targets.filter((t) => t.h < 24 || t.w < 24)
      const header = document.querySelector('[data-testid=app-header]')?.getBoundingClientRect()
      const bottom = [...document.querySelectorAll('nav')].find((n) => getComputedStyle(n).position === 'fixed' && n.getBoundingClientRect().top > 100)
      const main = document.querySelector('main')
      const lastChild = main?.querySelector('div > *:last-child')
      const mainPad = main ? getComputedStyle(main).paddingBottom : null
      const fonts = new Map()
      for (const el of document.querySelectorAll('main *')) { if (!el.childNodes.length) continue; const direct = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()); if (!direct) continue; const s = getComputedStyle(el); const k = s.fontSize; fonts.set(k, (fonts.get(k) ?? 0) + 1) }
      return {
        url: location.pathname + location.search, title: document.title, lang: document.documentElement.lang, h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim().slice(0, 60)),
        h2: [...document.querySelectorAll('h2')].map((h) => h.textContent.trim().slice(0, 50)),
        overflowX: doc.scrollWidth - doc.clientWidth, height: doc.scrollHeight, viewport: innerHeight,
        headerH: header ? Math.round(header.height) : null, bottomNavH: bottom ? Math.round(bottom.getBoundingClientRect().height) : null, mainPadBottom: mainPad,
        targets: targets.length, under44: under44.map((t) => `${t.tag} "${t.label}" ${t.w}x${t.h}`), under24: under24.map((t) => `${t.tag} "${t.label}" ${t.w}x${t.h}`),
        fontSizes: Object.fromEntries([...fonts].sort((a, b) => parseFloat(a[0]) - parseFloat(b[0]))),
        axe: axe.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, sample: v.nodes[0]?.target?.join(' ').slice(0, 90) })),
      }
    })
    out.push({ path: p, vp, status: res?.status(), errors: errors.slice(0, 3), ...metrics })
  }
  await ctx.close()
}
await browser.close()
fs.mkdirSync('reports', { recursive: true })
fs.writeFileSync(`reports/portal-e-${PHASE}-${label}.json`, JSON.stringify(out, null, 1))
console.log(label, 'pages', out.length, 'overflow', out.filter((o) => o.overflowX > 0).length, 'axe-pages', out.filter((o) => o.axe?.length).length, 'errors', out.filter((o) => o.errors?.length || o.error).length)
