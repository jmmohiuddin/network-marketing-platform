// usage: node api.mjs <stateEmail> <METHOD> <path> [jsonBody]
import fs from 'node:fs'
const [email, method, path, body] = process.argv.slice(2)
const state = JSON.parse(fs.readFileSync(`state/${email}.json`, 'utf8'))
const cookie = state.cookies.map((c) => `${c.name}=${c.value}`).join('; ')
const res = await fetch('http://127.0.0.1:3100' + path, { method, headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch', 'idempotency-key': crypto.randomUUID(), cookie }, body: body ? body : undefined })
console.log(res.status); console.log((await res.text()))
