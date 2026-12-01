import { open, QA, BASE, ID } from './mock.mjs'
import fs from 'node:fs'
const axeSrc = fs.readFileSync(`${QA}/node_modules/axe-core/axe.min.js`, 'utf8')
const PL = '00000000-0000-4000-8000-000000000101', P = '00000000-0000-4000-8000-000000000201', R = '00000000-0000-4000-8000-000000000301', B1 = '00000000-0000-4000-8000-000000000501'
const list = [
  ['analyst@acme.example', `/periods?calendar=${ID.calNL}`, {}],
  ['finance@acme.example', `/periods/${P}/runs/${R}/review`, {}],
  ['finance@acme.example', `/periods/${P}/runs/${R}/review?tab=lines`, {}],
  ['planadmin@acme.example', `/plans`, {}],
  ['planadmin@acme.example', `/plans/${PL}/versions/3`, {}],
  ['planadmin@acme.example', `/plans/${PL}/versions/3/caps`, {}],
  ['finance@acme.example', `/plans/${PL}/versions/3/change`, { versionState: 'in_review' }],
  ['planadmin@acme.example', `/plans/${PL}/versions/3/simulations/00000000-0000-4000-8000-000000000401`, {}],
  ['finance@acme.example', `/payouts`, {}],
  ['finance@acme.example', `/payouts/${B1}`, {}],
  ['finance@acme.example', `/payouts/reconciliation`, {}],
  ['compliance@acme.example', `/compliance/guardrails`, {}],
  ['executive@acme.example', `/overview?market=${ID.mktNL}`, {}],
  ['analyst@acme.example', `/periods/late`, {}],
  ['finance@acme.example', `/people/f90c362d-aebd-4fd5-a89c-c691017d703c/qualification`, {}],
]
for (const vp of ['desktop', 'mobile']) {
  for (const [email, path, opts] of list) {
    const { browser, page } = await open(email, vp, opts)
    await page.goto(BASE + path, { waitUntil: 'networkidle' }); await page.waitForTimeout(500)
    await page.addScriptTag({ content: axeSrc })
    const res = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((v) => ({ id: v.id, n: v.nodes.length, ex: v.nodes.slice(0, 2).map((n) => (n.any[0] ?? n.all[0] ?? n.none[0])?.message?.slice(0, 120) + ' :: ' + n.html.slice(0, 110)) })))
    console.log(vp, email.split('@')[0], path.replace(/00000000-0000-4000-8000-0000000/g, '…').slice(0, 70), res.length ? JSON.stringify(res) : 'clean')
    await browser.close()
  }
}
