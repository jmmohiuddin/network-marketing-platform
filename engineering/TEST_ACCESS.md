# Test access: one password for every access level

For trying the whole product by hand. It works only on a **local** development or browser-test database
(`nmp_dev`, `nmp_e2e`, on this machine, never `NODE_ENV=production`, never a staging server): the seed refuses a known
password anywhere else on purpose, because a shared password on a reachable server is a guessable one. On staging the
seed generates a random password and prints it once.

## 1. Seed

```bash
pnpm install
pnpm --filter @nmp/db reset                      # empty nmp_e2e, all migrations (MIGRATE_DATABASE_URL=.../nmp_e2e)
SEED_PASSWORD='<12+ characters>' pnpm --filter @nmp/api seed:e2e      # accounts, fixture markets and participants
SEED_PASSWORD='<same>' SEED_TOTP_SECRET=<base32, optional> pnpm --filter @nmp/api seed:test-access
```

`seed:test-access` prints the password, the authenticator secret and the accounts. It is idempotent: run it again to
change the password or the secret. Without `SEED_TOTP_SECRET` it generates one and prints it.

Add the printed secret (or the `otpauth://` URI) to one authenticator app once. Every account that has a second
factor then shows the same 6-digit code, so signing in as another role is: email, password, code.

## 2. Accounts (33)

| Level | Sign-in page | Accounts |
|---|---|---|
| Operations console (vendor) | `/signin/vendor` | `operator@vendor.example`, `operator2@vendor.example` |
| Company staff, tenant **acme** | `/signin` (company `acme`) | `admin`, `admin2`, `compliance`, `finance`, `finance2`, `analyst`, `support`, `dpo`, `dpo2`, `planadmin`, `payout`, `payout2`, `consultant`, `executive` `@acme.example` |
| Company staff, tenant **globex** | `/signin` (company `globex`) | the same 14 local parts `@globex.example` |
| Member portal, tenant acme | `/portal/signin` (company `acme`) | `member.de-b@acme.example` (distributor), `member.de-k@acme.example` (retail customer); DE-A keeps the e-mail it was invited with (printed by the script) |

Roles and what each can open: Tenant admin (settings, users, markets, integrations, audit), Compliance officer (the
widest set), Finance approver, Commission analyst, Support agent, DPO (privacy), Plan administrator, Payout officer,
Implementation consultant (imports), Executive read-only (overview). Two of each privileged role exist because
approvals need a second person (separation of duties): sign in as `admin` to prepare and `admin2` to approve.

## 3. Run

```bash
export DATABASE_URL=postgres://nmp_app:nmp_app_local@127.0.0.1:5432/nmp_e2e MIGRATE_DATABASE_URL=postgres://127.0.0.1:5432/nmp_e2e
export SECRET_ENCRYPTION_KEY=$(openssl rand -base64 32) COOKIE_SECURE=false NODE_ENV=development
pnpm dev:api        # http://127.0.0.1:4000
pnpm dev:web        # http://127.0.0.1:3100
```

Open the web app on `127.0.0.1` (the session cookie belongs to that host).

## Safety notes

- The password and secret are known to whoever reads this output: keep the database local and synthetic.
- The script touches only the accounts the seed created and portal accounts it creates itself; it never runs against
  a database outside the seed allow-list.
- Sign-in has a lockout and rate limit; wait 30 seconds after a refusal.
