// usage: node portal-login.mjs <tenant> <email> [password]  -> state/portal-member.json (Playwright storageState)
// Signs in to the PORTAL realm with an e-mailed code (POST /v1/auth/portal-codes, then portal-sessions {tenant,email,code}) when no password is given.
import fs from 'node:fs'
const [tenant, email, password] = process.argv.slice(2)
const MAIL = '/home/user/network-marketing-platform/var/mail'
const BASE = 'http://127.0.0.1:3100'
const jar = new Map()
async function call(path, body, method = 'POST') {
  const res = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch', cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') }, body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined, redirect: 'manual' })
  for (const c of res.headers.getSetCookie?.() ?? []) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar.set(kv.slice(0, i), kv.slice(i + 1)) }
  const text = await res.text(); let json = null; try { json = JSON.parse(text) } catch {}
  return { status: res.status, json, text }
}
let login
if (password) {
  login = await call('/v1/auth/portal-sessions', { tenant, email, password })
} else {
  const before = new Set(fs.existsSync(MAIL) ? fs.readdirSync(MAIL) : [])
  if (process.env.CODE) before.clear()
  const req = await call('/v1/auth/portal-codes', { tenant, email })
  if (req.status !== 202) { console.error('code request failed', req.status, req.text.slice(0, 300)); process.exit(1) }
  let code = null
  for (let i = 0; i < 40 && !code; i++) {
    await new Promise((r) => setTimeout(r, 500))
    for (const f of fs.readdirSync(MAIL).filter((f) => !before.has(f))) {
      const text = fs.readFileSync(`${MAIL}/${f}`, 'utf8')
      if (text.includes(`To: ${email}`)) { const m = /code is (\d{6})/.exec(text); if (m) code = m[1] }
    }
  }
  if (!code) { console.error('no code mail'); process.exit(1) }
  login = await call('/v1/auth/portal-sessions', { tenant, email, code })
}
if (login.status >= 300) { console.error('login failed', login.status, login.text.slice(0, 300)); process.exit(1) }
const me = await call('/v1/me', null, 'GET')
console.log(email, 'me', me.status, me.json?.data?.realm, JSON.stringify(me.json?.data?.mfa), me.json?.data?.participant?.display_name)
const cookies = [...jar].map(([name, value]) => ({ name, value, domain: '127.0.0.1', path: '/', httpOnly: true, secure: false, sameSite: 'Strict', expires: -1 }))
fs.writeFileSync('state/portal-member.json', JSON.stringify({ cookies, origins: [] }))
