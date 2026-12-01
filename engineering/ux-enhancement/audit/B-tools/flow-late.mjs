import { open, QA, BASE } from './mock.mjs'
for (const vp of ['mobile', 'desktop']) {
  const { browser, page } = await open('analyst@acme.example', vp, {})
  await page.goto(`${BASE}/periods/late`, { waitUntil: 'networkidle' }); await page.waitForTimeout(600)
  const before = await page.evaluate(() => ({ y: scrollY, panel: Math.round(document.querySelector('[data-testid=diagnostic]').getBoundingClientRect().top + scrollY), vh: innerHeight }))
  await page.getByRole('button', { name: /Diagnose SO-77100/ }).click(); await page.waitForTimeout(500)
  const after = await page.evaluate(() => ({ y: scrollY, panelTop: Math.round(document.querySelector('[data-testid=diagnostic]').getBoundingClientRect().top), panelInView: document.querySelector('[data-testid=diagnostic]').getBoundingClientRect().top < innerHeight, focus: document.activeElement?.getAttribute('aria-label') }))
  console.log(vp, 'before', JSON.stringify(before), 'after click', JSON.stringify(after))
  await page.screenshot({ path: `${QA}/audit_b/out/late-diagnose.${vp}.png` })
  await browser.close()
}
