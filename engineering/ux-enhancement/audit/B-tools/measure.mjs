import { open, BASE, ID } from './mock.mjs'
const P = '00000000-0000-4000-8000-000000000201', R = '00000000-0000-4000-8000-000000000301', PL = '00000000-0000-4000-8000-000000000101', B1 = '00000000-0000-4000-8000-000000000501'
const jobs = [
  ['periods', 'analyst@acme.example', `/periods?calendar=${ID.calNL}`, { lifecycle: '[aria-labelledby=timeline-title]', kpis: '[data-testid=kpis]', table: 'table', targetRow: 'tr[aria-current=true]', diagnostics: '[data-testid=diagnostics]' }],
  ['review', 'finance@acme.example', `/periods/${P}/runs/${R}/review`, { kpis: '[data-testid=kpis]', tabs: '[role=tablist]', panel: '[role=tabpanel] table' }],
  ['version', 'planadmin@acme.example', `/plans/${PL}/versions/3`, { facts: '[aria-label="Version fields"]', kpis: '[data-testid=kpis]', tabs: '[role=tablist]', firstRule: '#pass-1', approvalBar: 'section[aria-label=Approval]' }],
  ['batch', 'finance@acme.example', `/payouts/${B1}`, { tabs: '[role=tablist]', inspector: '#inspector-title' }],
  ['recon', 'finance@acme.example', `/payouts/reconciliation`, { kpis: '[data-testid=kpis]', instructions: 'table[aria-label], table', exceptionsHeading: 'h2:has-text("Exceptions")' }],
]
for (const vp of ['desktop', 'mobile']) {
  for (const [name, email, path, sels] of jobs) {
    const { browser, page } = await open(email, vp, {})
    await page.goto(BASE + path, { waitUntil: 'networkidle' }); await page.waitForTimeout(500)
    const out = { page: name, vp, vh: page.viewportSize().height }
    out.h1 = Math.round(await page.evaluate(() => document.querySelector('h1').getBoundingClientRect().top + scrollY))
    out.pageH = await page.evaluate(() => document.documentElement.scrollHeight)
    for (const [k, s] of Object.entries(sels)) {
      const el = page.locator(s).first()
      out[k] = (await el.count()) ? Math.round(await el.evaluate((e) => e.getBoundingClientRect().top + scrollY)) : null
    }
    if (name === 'recon') { out.exceptionsHeading = Math.round(await page.getByRole('heading', { name: 'Exceptions' }).first().evaluate((e) => e.getBoundingClientRect().top + scrollY)) }
    console.log(JSON.stringify(out))
    await browser.close()
  }
}
