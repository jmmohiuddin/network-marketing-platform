// Mock API in front of the real one for the SERVER-side calls of a second Next server (:3101, API_URL=http://127.0.0.1:4100).
// Fixture routes come from portal-fixtures.mjs; everything else is forwarded to the real API on :4000.
// Scenario is switched with GET /__scenario?name=rich|blocked|passthrough&nav=team|customers
import http from 'node:http'
import { handle } from './portal-fixtures.mjs'
let scenario = 'rich'
let nav = 'keep'
const REAL = 'http://127.0.0.1:4000'
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  if (url.pathname === '/__scenario') { scenario = url.searchParams.get('name') ?? scenario; nav = url.searchParams.get('nav') ?? nav; res.end(JSON.stringify({ scenario, nav })); return }
  const h = handle(scenario, req.method, url.pathname, url.searchParams)
  if (h !== null) { res.writeHead(h.status, { 'content-type': 'application/json' }); res.end(JSON.stringify(h.json)); return }
  const chunks = []
  for await (const c of req) chunks.push(c)
  const headers = { ...req.headers }; delete headers.host
  const up = await fetch(REAL + req.url, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks), redirect: 'manual' })
  let body = Buffer.from(await up.arrayBuffer())
  if (url.pathname === '/v1/me' && nav === 'customers' && up.status === 200) {
    const j = JSON.parse(body.toString()); j.data.navigation = j.data.navigation.map((n) => (n.key === 'team' ? { key: 'customers', path: '/portal/customers', label: 'Customers' } : n)); j.data.participant.has_downline = false; body = Buffer.from(JSON.stringify(j))
  }
  const out = {}; up.headers.forEach((v, k) => { if (!['content-encoding', 'content-length', 'transfer-encoding'].includes(k)) out[k] = v })
  res.writeHead(up.status, out); res.end(body)
}).listen(4100, '127.0.0.1', () => console.log('mock on 4100'))
