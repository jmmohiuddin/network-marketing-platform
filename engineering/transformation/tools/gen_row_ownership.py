#!/usr/bin/env python3
"""Generate 03b_ROW_OWNERSHIP.md from the detail rows of 03_GAP_ANALYSIS_MATRIX.md (section 6) and fail if a row is missing,
duplicated or unowned. Run from the repo root:  python3 engineering/transformation/tools/gen_row_ownership.py [--check]
The ownership rules below are THE assignment of every requirement row to exactly one primary increment; 08 refers to this file
instead of blanket row ranges. Edit OVERRIDES (not the generated file) to change an owner."""
import re, sys, pathlib, collections

D = pathlib.Path(__file__).resolve().parent.parent
src = (D / '03_GAP_ANALYSIS_MATRIX.md').read_text().split('\n')
start = next(i for i, l in enumerate(src) if l.startswith('## 6. Matrix by area'))
end = next(i for i, l in enumerate(src) if l.startswith('## 7. Unresolved'))
rows = []
for l in src[start:end]:
    m = re.match(r'\| `([A-Z]+)/([A-Za-z0-9-]+)` \| (.*?) \| (exists|enhance|new|conflict|drop)', l)
    if m:
        rows.append((m.group(1), m.group(2), re.sub(r'\s+', ' ', m.group(3)).replace('|', '/')[:70], m.group(4)))

DEFAULT = {'CAT': 'DPS-2', 'CHK': 'DPS-4', 'SUB': 'DPS-7', 'SVC': 'DPS-8b', 'CMN': 'DPS-4', 'WAL': 'DPS-5', 'REG': 'DPS-1',
           'SAL': 'DPS-4', 'CRM': 'DPS-9', 'NET': 'DPS-9', 'LRN': 'DPS-10', 'RES': 'DPS-10', 'DSH': 'DPS-1', 'ADM': 'DPS-11',
           'INT': 'DPS-3', 'DLV': 'DPS-0'}
O = {}
def setr(area, ids, inc, note=''):
    for i in ids.split():
        O[(area, i)] = (inc, note)
# DSH: shell/nav/locale rows are DPS-1; widgets arrive with their source increment (D1-D12 are KPI rows, NOT shell rows)
setr('DSH', 'D1 D7 D14 D15 D16 D17 D18 D19 D23 D24 D26 D29 D30 D32 D36 D40', 'DPS-1', 'shell, nav, locale, forms, PWA manifest')
setr('DSH', 'D20', 'DPS-0', 'nav seam (0b.5)')
setr('DSH', 'D4 D5 D10 D11 D12 D31 D33 D34 D38', 'DPS-4', 'widget/screen arrives with sales (pending commissions widget OFF until OD-32)')
setr('DSH', 'D2 D3 D28', 'DPS-5', 'earnings and balance widgets')
setr('DSH', 'D9', 'DPS-7', 'dark until subscriptions ship')
setr('DSH', 'D6 D8 D13 D35', 'DPS-9', 'dark until network/CRM sources ship (D6 also needs OD-14)')
setr('DSH', 'D21 D37', 'DPS-11', 'admin nav completion and analytics; nav grows per increment')
setr('DSH', 'D27', 'DPS-3', 'wording guardrails (E-ADR-DPS-07)')
# CMN: kinds beyond direct have an owner (DPS-14)
setr('CMN', 'CE-04 CE-05 CE-08 CE-09', 'DPS-14', 'referral L1, team, performance bonus, campaign (`commission_campaign`): per-market counsel_confirmed gates')
setr('CMN', 'CE-06', 'DPS-7', 'recurring')
setr('CMN', 'CE-07', 'DPS-8a', 'service commission (net fee after delivery acceptance)')
setr('CMN', 'CE-15', 'DPS-4', 'failed payment (failed renewal stub DPS-7)')
setr('CMN', 'CE-21 CE-22', 'DPS-3', 'integrity and market gating')
setr('CMN', 'CE-25 CE-26', 'DPS-5', 'notifications; withholding timing')
setr('CMN', 'CE-27', 'DPS-0', 'preservation (P1-P11)')
setr('CMN', 'CE-29', 'DPS-6', 'scale and performance')
setr('CMN', 'CE-30', 'DPS-2', 'marketplace commission text (hidden until disclosure published)')
# SVC: 8a = inquiry, consultation, fixed-price service sale, order tracking; 8b = versioned quotes, milestones, delivery teams, retainers
setr('SVC', 'S-01 S-02 S-03 S-04 S-05 S-06 S-07 S-12 S-14 S-16 S-21 S-22 S-23 S-24 S-25 S-28 S-29 S-31 S-35', 'DPS-8a', 'inquiry, consultation, staff-created fixed-price service sale, order status')
setr('SVC', 'S-26', 'DPS-11', 'service analytics (needs DPS-8a data)')
setr('SVC', 'S-30', 'DPS-8a', 'exists: audit/idempotency/RBAC on every state change')
# WAL
setr('WAL', 'W-02', 'DPS-4', 'pending commission display (flagged OFF until ADR)')
setr('WAL', 'W-17', 'DPS-13', 'real payout rails need own ADR + provider eligibility (interim bank_file_csv in DPS-5)')
setr('WAL', 'W-30', 'DEFERRED', 'conditional on tax-adviser confirmation; needs a new ledger event `tax_remitted` which breaks the DPS-0..6 ledger freeze: post-pilot increment with its own ADR')
setr('WAL', 'W-14', 'DPS-5', 'request-driven FULL-payable selection in scope; partial amounts out of scope')
# SAL
setr('SAL', 'SC4 SC25 SC30 SC31 SC32', 'DPS-1', 'public edge, invite link OFF, locales, preservation')
setr('SAL', 'SC7 SC35', 'DPS-0', 'tenant_by_host, shared limiter')
setr('SAL', 'SC8', 'DPS-2', 'public offering pages (flagged)')
setr('SAL', 'SC3', 'DPS-8a', 'service-specific link lands on inquiry page')
setr('SAL', 'SC5 SC10 SC16 SC19 SC29 SC33', 'DPS-9', 'campaign links, landing pages, funnel, staff admin; SC33 legacy lead form stays interim until CRM (OD-34)')
setr('SAL', 'SC23 SC24', 'DPS-3', 'self-referral and fraud signals')
# ADM
setr('ADM', 'AA-03 AA-13', 'DPS-2', 'admin adds offerings; settings registry')
setr('ADM', 'AA-04 AA-09 AA-12 AA-14', 'DPS-4', 'orders, commissions, refunds, attention queue')
setr('ADM', 'AA-10', 'DPS-5', 'balances and withdrawals admin')
setr('ADM', 'AA-05', 'DPS-7', 'subscriptions screen')
setr('ADM', 'AA-06', 'DPS-1', 'members management')
setr('ADM', 'AA-07 AA-08', 'DPS-9', 'customers and network admin')
setr('ADM', 'AA-11', 'DPS-10', 'marketing resources admin')
# INT
setr('INT', 'IC-06', 'DPS-5', 'unauthorised withdrawals')
setr('INT', 'IC-17 IC-15 IC-24 IC-30', 'DPS-6', 'complaints, legacy claims, tax, abuse tests')
setr('INT', 'IC-18 IC-25 IC-26', 'DPS-1', 'agreements, data protection, Bengali legal text')
setr('INT', 'IC-19 IC-20', 'DPS-4', 'commission-schedule disclosure, customer T&C at checkout')
setr('INT', 'IC-23', 'DPS-13', 'authoring per-market packs (conditional)')
setr('INT', 'IC-27', 'DPS-0', 'operator positioning ADR (E-ADR-DPS-01)')
# DLV
setr('DLV', 'D7', 'DPS-1', 'back-fill (lazy get-or-create unless OD-02 says real members exist)')
setr('DLV', 'D8 D9 D26', 'DPS-13', 'legacy import/claim (conditional), per-market gating')
setr('DLV', 'D17', 'DPS-4', 'negative-path suites')
setr('DLV', 'D18 D19 D24 D25', 'DPS-6', 'security, performance, production readiness, public site routing')
setr('DLV', 'D22', 'DPS-3', 'wording-test narrowing (ADR in DPS-0)')
# CRM, REG, RES, CHK, SUB, LRN
setr('CRM', 'C15', 'DPS-8a', 'service inquiry to lead mapping')
setr('REG', 'G1', 'DPS-0', 'tenant_by_host')
setr('REG', 'G30', 'DPS-9', 'funnel evidence')
setr('REG', 'G32', 'DPS-12', 'customer registration via the same link: only if a customer realm is built')
setr('REG', 'G33', 'NOT PLANNED', 'drop in the pilot; MARKET-DEPENDENT (07 s2.2 India; payout identity is CR-15/CG-21)')
setr('RES', 'RC4', 'DPS-2', 'media store (shared with catalogue)')
setr('CHK', 'C-14', 'DPS-7', 'renewal reminders')
setr('CHK', 'C-25', 'DPS-6', 'retention, privacy, evidence')
setr('CHK', 'C-03', 'DPS-4', 'token pages + OTP (E-ADR-DPS-03); a customer realm (DPS-12) only if later approved')

out = collections.OrderedDict()
seen = set()
for a, i, req, st in rows:
    if (a, i) in seen:
        sys.exit(f'duplicate row {a}/{i}')
    seen.add((a, i))
    inc, note = O.get((a, i), (DEFAULT[a], ''))
    if st == 'drop' and inc not in ('NOT PLANNED', 'DEFERRED'):
        inc, note = 'NOT PLANNED', (note or 'status drop in 03')
    out[(a, i)] = (inc, st, req, note)
unknown = [k for k in O if k not in seen]
if unknown:
    sys.exit(f'overrides name unknown rows: {unknown}')
counts = collections.Counter(v[0] for v in out.values())
if '--check' in sys.argv:
    print(f'{len(out)} rows, each with exactly one owner; per owner: {dict(sorted(counts.items()))}')
    sys.exit(0)
L = ['# 03b - Requirement row ownership (generated; do not edit by hand)', '',
     'Generated by `tools/gen_row_ownership.py` from the detail rows of `03_GAP_ANALYSIS_MATRIX.md` section 6. Every row appears exactly once with ONE primary owner increment; this replaces the blanket row ranges that earlier drafts of `08` section 1.4 carried (for example `DSH/D1-D12` as \'shell\' rows: D1-D12 are KPI/widget rows that depend on DPS-4/5/7/9, while the nav, locale, form and PWA rows are D16-D20, D29, D30, D32). Statuses are 03\'s (`drop` = not planned). Slices: DPS-4 rows are cut into 4a/4b/4c, DPS-8 into 8a/8b, at each increment\'s PLAN.md time. Owner `DEFERRED` / `NOT PLANNED` rows are not built in the roadmap.', '',
     f'Rows: {len(out)} (the headline in 03 section 3 says 541). Per owner: ' + ', '.join(f'{k} {v}' for k, v in sorted(counts.items())) + '.', '',
     '| Row | Requirement (truncated) | 03 status | Owner increment | Note |', '|---|---|---|---|---|']
for (a, i), (inc, st, req, note) in out.items():
    L.append(f'| `{a}/{i}` | {req} | {st} | {inc} | {note} |')
(D / '03b_ROW_OWNERSHIP.md').write_text('\n'.join(L) + '\n')
print(f'wrote 03b_ROW_OWNERSHIP.md: {len(out)} rows')
