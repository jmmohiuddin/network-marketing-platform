// Area E flows (fixture server :3101 unless noted). Prints observations as JSON lines; screenshots under shots/portal-e/flows
import { createRequire } from 'node:module'
import fs from 'node:fs'
const require = createRequire('/home/user/network-marketing-platform/package.json')
const { chromium } = require('@playwright/test')
const { install } = await import(new URL('./portal-install.mjs', import.meta.url).href)
const BASE = 'http://127.0.0.1:3101'
const R0 = '10000000-0000-4000-8000-000000000001'
const L0 = '20000000-0000-4000-8000-000000000001'
const SIZES = { m390: [390, 844, true], d1440: [1440, 900, false], t768: [768, 1024, false] }
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' })
fs.mkdirSync('shots/portal-e/flows', { recursive: true })
const log = (k, v) => console.log(JSON.stringify({ k, ...v }))
async function open(vp) {
  const [width, height, mobile] = SIZES[vp]
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, storageState: JSON.parse(fs.readFileSync('state/portal-member.json', 'utf8')) })
  await install(ctx)
  return { ctx, page: await ctx.newPage() }
}
const active = (page) => page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName.toLowerCase()}${a.id ? '#' + a.id : ''} "${(a.getAttribute('aria-label') || a.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50)}"` : null })

// 1. Tab order on Home (phone)
{
  const { ctx, page } = await open('m390')
  await page.goto(BASE + '/portal', { waitUntil: 'networkidle' })
  const first = await active(page)
  const order = []
  for (let i = 0; i < 14; i++) { await page.keyboard.press('Tab'); order.push(await active(page)) }
  log('home.initialFocus', { first })
  log('home.tabOrder', { order })
  // a11y tree landmarks
  const lm = await page.evaluate(() => [...document.querySelectorAll('header,nav,main,aside,section[aria-label],section[aria-labelledby],footer,[role=dialog],dialog')].map((e) => `${e.tagName.toLowerCase()}${e.getAttribute('aria-label') ? `[${e.getAttribute('aria-label')}]` : ''}${e.getAttribute('aria-labelledby') ? '[lb]' : ''}`))
  log('home.landmarks', { lm })
  await ctx.close()
}

// 2. Statement -> How calculated (sheet on phone): dialog semantics, focus, Escape, URL
{
  const { ctx, page } = await open('m390')
  await page.goto(`${BASE}/portal/earnings/${R0}`, { waitUntil: 'networkidle' })
  const links = await page.getByRole('link', { name: /How calculated/ }).count()
  log('statement.howLinks', { links })
  await page.getByRole('link', { name: /How calculated/ }).first().click()
  await page.waitForTimeout(800)
  const dlg = await page.evaluate(() => { const d = document.querySelector('dialog'); return d ? { open: d.open, modal: d.getAttribute('aria-modal'), label: d.getAttribute('aria-label'), h: Math.round(d.getBoundingClientRect().height), vh: innerHeight } : null })
  log('sheet.dialog', { dlg, url: page.url().replace(BASE, ''), focus: await active(page) })
  await page.screenshot({ path: 'shots/portal-e/flows/sheet-open.m390.png' })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(600)
  log('sheet.afterEscape', { url: page.url().replace(BASE, ''), dialog: await page.evaluate(() => !!document.querySelector('dialog[open]')), focus: await active(page), scrollY: await page.evaluate(() => scrollY) })
  // Back button behaviour from sheet
  await page.getByRole('link', { name: /How calculated/ }).nth(1).click()
  await page.waitForTimeout(600)
  await page.goBack()
  await page.waitForTimeout(600)
  log('sheet.browserBack', { url: page.url().replace(BASE, ''), dialog: await page.evaluate(() => !!document.querySelector('dialog[open]')) })
  await ctx.close()
}

// 3. Sheet vs side panel at 768 and 1440
for (const vp of ['t768', 'd1440']) {
  const { ctx, page } = await open(vp)
  await page.goto(`${BASE}/portal/earnings/${R0}/lines/${L0}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  const r = await page.evaluate(() => ({ dialog: !!document.querySelector('dialog[open]'), aside: !!document.querySelector('aside[data-side-panel]') }))
  log(`explain.${vp}`, r)
  await page.screenshot({ path: `shots/portal-e/flows/explain.${vp}.png` })
  await ctx.close()
}

// 4. Dispute flow (POST mocked)
{
  const { ctx, page } = await open('m390')
  await page.goto(`${BASE}/portal/earnings/${R0}/lines/${L0}/dispute`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Send dispute' }).click()
  await page.waitForTimeout(300)
  const err = await page.evaluate(() => { const t = document.querySelector('textarea'); return { invalid: t?.getAttribute('aria-invalid'), describedby: t?.getAttribute('aria-describedby'), errorText: document.getElementById(t?.getAttribute('aria-describedby') ?? '')?.textContent, focus: document.activeElement?.tagName } })
  log('dispute.emptySubmit', err)
  await page.screenshot({ path: 'shots/portal-e/flows/dispute-error.m390.png' })
  await page.getByRole('textbox').fill('The 30,000 EUR volume of my second level was counted twice.')
  await page.getByRole('button', { name: 'Send dispute' }).click()
  await page.waitForTimeout(500)
  log('dispute.sent', { h1: await page.locator('h1').textContent(), focus: await active(page), live: await page.evaluate(() => [...document.querySelectorAll('[role=status],[role=alert]')].map((e) => e.textContent.trim().slice(0, 60))) })
  await page.screenshot({ path: 'shots/portal-e/flows/dispute-sent.m390.png' })
  await ctx.close()
}

// 5. Payment details change (PUT + reauth mocked)
{
  const { ctx, page } = await open('m390')
  await page.goto(`${BASE}/portal/more/payment-details`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Change bank details' }).click()
  await page.screenshot({ path: 'shots/portal-e/flows/bank-step1.m390.png' })
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Save bank details' }).click()
  await page.waitForTimeout(300)
  log('bank.emptySubmit', { errors: await page.evaluate(() => [...document.querySelectorAll('[aria-invalid=true]')].map((e) => e.id)), focus: await active(page) })
  await page.screenshot({ path: 'shots/portal-e/flows/bank-step2-errors.m390.png' })
  await page.locator('#bank-holder').fill('Dana Example')
  await page.locator('#bank-iban').fill('DE89 3704 0044 0532 0130 00')
  await page.getByRole('button', { name: 'Save bank details' }).click()
  await page.waitForTimeout(500)
  const modal = await page.evaluate(() => { const d = document.querySelector('dialog[open], [role=dialog]'); return d ? { tag: d.tagName, label: d.getAttribute('aria-label') || d.getAttribute('aria-labelledby'), h: Math.round(d.getBoundingClientRect().height), w: Math.round(d.getBoundingClientRect().width) } : null })
  log('bank.stepUp', { modal, focus: await active(page) })
  await page.screenshot({ path: 'shots/portal-e/flows/bank-stepup.m390.png' })
  await ctx.close()
}

// 6. Privacy request (POST mocked): erasure
{
  const { ctx, page } = await open('m390')
  await page.goto(`${BASE}/portal/more/my-data`, { waitUntil: 'networkidle' })
  await page.getByLabel(/Erase my data/).check()
  await page.waitForTimeout(200)
  await page.screenshot({ path: 'shots/portal-e/flows/erasure.m390.png', fullPage: true })
  await page.getByRole('button', { name: 'Send request' }).click()
  await page.waitForTimeout(300)
  log('privacy.erasureNoAck', { errors: await page.evaluate(() => [...document.querySelectorAll('[aria-invalid=true]')].map((e) => e.id || e.name)) })
  await ctx.close()
}

// 7. Notifications: mark read, mark all (fixture)
{
  const { ctx, page } = await open('m390')
  await page.goto(`${BASE}/portal/more/notifications`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /Mark read: Statement ready/ }).click()
  await page.waitForTimeout(400)
  log('notif.markOne', { statusText: await page.evaluate(() => [...document.querySelectorAll('[role=status]')].map((e) => e.textContent.trim().slice(0, 60))), focus: await active(page) })
  await page.getByRole('tab', { name: 'Channels' }).click().catch(() => null)
  await page.getByRole('radio', { name: 'Channels' }).click().catch(() => null)
  await page.waitForTimeout(500)
  await page.screenshot({ path: 'shots/portal-e/flows/channels.m390.png', fullPage: true })
  const sw = await page.evaluate(() => [...document.querySelectorAll('input[role=switch]')].map((i) => { const r = i.parentElement.getBoundingClientRect(); return { checked: i.checked, disabled: i.disabled, label: document.querySelector(`label[for="${i.id}"]`)?.textContent, w: Math.round(r.width), h: Math.round(r.height) } }))
  log('channels.switches', { sw })
  await ctx.close()
}
await browser.close()
