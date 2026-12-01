import { open, BASE } from './mock.mjs'
for (const vp of ['desktop', 'mobile']) {
  const { browser, page } = await open('planadmin@acme.example', vp, {})
  await page.goto(`${BASE}/plans/00000000-0000-4000-8000-000000000101/versions/3`, { waitUntil: 'networkidle' }); await page.waitForTimeout(500)
  const hs = await page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby^="pass-"] > ul > li')].map((li) => Math.round(li.getBoundingClientRect().height)))
  const delBtns = await page.evaluate(() => [...document.querySelectorAll('button[aria-label^="Delete rule"]')].length)
  const kpiBlock = await page.evaluate(() => { const k = document.querySelector('[data-testid=kpis]').getBoundingClientRect(); return Math.round(k.height) })
  console.log(vp, 'rule rows', hs.length, 'median h', hs.sort((a, b) => a - b)[Math.floor(hs.length / 2)], 'min', Math.min(...hs), 'max', Math.max(...hs), 'delete buttons', delBtns, 'kpi block h', kpiBlock)
  await browser.close()
}
