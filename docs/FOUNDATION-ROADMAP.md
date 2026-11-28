# Qrouter Foundation Roadmap (Blueprint)

Status: draft for approval. Source of truth for direction until superseded.
Written to be a blueprint with a correct key structure and zero slop.

---

## 0. What I verified before writing this

I did not guess. I read the actual repository and the actual reference, read-only.

Qrouter (`/Users/b.l.a.c.k.o.p.s/Documents/ISP/Qrouter`, git repo, branch `feat/vouchers`, HEAD `e105838`, plus uncommitted changes, nothing modified by me):

- Stack: Node + TypeScript, Express 4, Prisma 5.6 on PostgreSQL, React 18 + Vite 4 + Tailwind 3, JWT + bcrypt, `node-cron`. `npx tsc --noEmit` passes for backend and frontend. No tests, no Prisma migrations (`prisma db push`), no Redis use, no live DB in this environment.
- 24 Prisma models / 13 enums today. Real working pieces: admin JWT, organization scoping (`resolveTenant`), plans CRUD, sessions + MikroTik provisioning, M-Pesa Daraja (mocked in `NODE_ENV=development`, auto-succeeds after 10s), wallets + invoices + recurring subscriptions + nightly renewal cron, a simplified NAS layer (MikroTik adapter only), RADIUS accounting ingestion (not a RADIUS auth server), prepaid vouchers (on `feat/vouchers`), runtime branding, best-effort audit logging.
- Full defect inventory captured separately (see section 9).

Reference, Splynx (https://splynx.com, verified live; product v6.0; researched from the site, wiki, and its machine-readable OpenAPI 3.0 spec `https://api-doc.splynx.com/release-6.0.json`, 358 paths / 656 operations / 564 schemas / 23 tags). My full source-cited research notes are the basis for section 2 and 6. Items I could not verify are marked, not fabricated.

---

## 1. Correct direction

Qrouter is an ISP operations system. The goal you set is: **Qrouter should be an ISP system that works exactly as Splynx** (https://splynx.com). Combined with your constraints, the direction is:

- **System name remains Qrouter.** Qrouter is the product name; nothing is renamed. "Work exactly as Splynx" means match Splynx's verified behavior and structure, not rename Qrouter or clone Splynx's brand. Keep `Qrouter` in UI, docs, package names, and identifiers. 
- **One product, one truth.** A single clean data model, one source per fact, no stubs, no fake data, no dead UI, no slop. Rebuild the foundation rather than patch slop.
- **Splynx semantics, not Splynx cloning.** Match Splynx's verified core structure and behavior (customers, services, tariff plans, recurring + prepaid billing, invoices/transactions/payments, tax, RADIUS, IPAM, bandwidth FUP/CAP, ticketing, scheduling, inventory, CRM, portal, open API, webhooks, administration). Match the model and the rules, not Splynx's private implementation, and not its separate paid products unless you ask.
- **Minimal UI, always.** Fewest elements that accomplish the task; no decoration; every element functional; real loading/empty/error states; keyboard + contrast; no fabricated stats. This is now a global rule (see section 4.3). Direction stays yours via a per-project `DESIGN.md`.
- **Anti-slop enforced.** The `antislop` skills are installed globally; mode `during`. Nothing ships without the mandatory PASS/FAIL Delivery Gate. No slop.
- **No data loss, no destroying work.** I will not wipe your uncommitted changes or rewrite history. The rebuild happens on a new clean branch/worktree; your current tree stays intact.

---

## 2. What "work exactly as Splynx" means, honestly

Splynx is a mature commercial product. Full parity is a large, phased build, not a one-shot change. Verified scope:

**Core (in every Splynx license), the realistic parity target:**
- **Billing & Payments:** two engines, Recurring and Prepaid; billing day; prepaid/postpaid; pro-rata; cancellation/activation/cancellation fees; contract duration + auto-renew; discounts (timed, % or fixed); service period; invoices + items + status (not_paid/paid/pending/deleted); **proforma invoices**; **credit notes**; **quotes** + e-sign; transactions (debit/credit, tax, category, period); payments + methods + saved accounts + auto-charge; **payment gateways**; **bank reconciliation / payment statements**; **refill/prepaid cards + series**; hotspot vouchers; fees + **tax**; customer financial view; **accounting sync**; VoIP/voice billing; reseller/partner revenue; data cap + top-ups; aggregated sub-account billing.
- **CRM / Sales:** customers (person/company, status, category, linked accounts, contacts, custom fields, documents/signed contracts, notes, activity log, comments, GPS); **leads** + custom pipeline + convert-to-customer; quotes; communications (email/SMS/WhatsApp/calls, templates, queues, inboxes, logs); public sign-up forms; **customer portal** + white-label app; administration (roles/permissions, partners, locations, realms, modules, company info).
- **Ticketing:** create/assign; custom statuses/types/groups/teams; priority; messages + attachments; internal notes; multiple inboxes; automation/workflows; canned replies; SLA; feedback; linked task; merge; notifications; reports.
- **Scheduling / Field services:** projects; tasks (work orders); custom workflow statuses; calendar; maps; checklists; task templates; worklogs/time tracking; teams; comments/attachments; inventory integration; sell/rent equipment; field mobile app.
- **Inventory:** products; items (barcode, serial, cost, status, mark); multi-location stock; suppliers/vendors; supplier invoices; sell; rent; low-stock; returns; barcode; linked hardware; scheduling/CRM/ACS links.
- **Networking / NMS:** **RADIUS server** (auth, accounting, blocking, speed; realms; NAS; authorization methods; accounting methods); **TR-069 ACS** hook; **CPE**; **IPAM** (IPv4/IPv6, pools, delegated prefixes, network sites/maps, multi-site); **bandwidth** (per-plan speed, guaranteed speed, aggregation/contention, burst, priority; router sectors; **FUP**; **CAP + top-ups**; traffic accounting); **monitoring** (SNMP/PING/SSH, vendors, groups, alerts, backups, change control, weathermap); hotspot + vouchers.
- **Open API:** REST v2, OpenAPI, API keys + permissions, auth (basic/HMAC/token + 2FA), search/order/limit, custom fields, file upload, **hooks + webhooks** (signed, retried), custom modules, add-on system, CDR import, logs, dashboard.

**Paid add-ons in Splynx, NOT core parity by default:** specific ERP/accounting connectors, Huawei OLT GPON, **ACS Server (TR-069, separate licensing, GenieACS-based)**, **Whalebone Peacemaker cybersecurity**, many listed add-ons (Cashdesk, Referral, Agents/Resellers, Realms, FCC 477, e-invoicing, QoE, etc.).

**Separate products, NOT part of core parity:** **Powerlynx** Wi-Fi Hotspot (separate cloud product), Whalebone, and Splynx **MCP** servers (separate tooling). **Splynx AI** + MCP are included in Splynx licensing but are separate capabilities, not the ISP core.

**Pricing** in Splynx is per active subscriber/month; it does not change our build scope. **Not asserted:** exact private implementation, unlisted rate tables, which logo is built-in vs add-on connector, or anything not on the verified pages. Confirmed not present as a single formal Splynx ERD/migration document.

**Mapping to Qrouter today:** Qrouter's `Organization` is Splynx's tenant; Splynx `Partner` (reseller) and `Location` are additional scopes we should add. Qrouter's `Plan` maps to Splynx **Tariff** (five types + CAP top-up), `Session` to service usage/online, `Voucher` to refill/prepaid cards + hotspot vouchers, `Wallet`/`Invoice`/`Payment`/`Subscription` to Splynx Finance, `NasDevice` to Splynx **Router/NAS**, `NetworkAlert` to Splynx **Monitoring**, `Ticket*` schema (unused) to Splynx **Support**, and the dormant `ApiKey`/`Role`/`Permission` to Splynx **Administration**. Qrouter is Kenya-focused today (KES, M-Pesa Daraja, Africa's Talking, +254, Africa/Nairobi, MikroTik hotspot). To match Splynx we keep those as **adapters/regional packs**, not core assumptions; multi-currency + pluggable payment/NAS/SMS are the core. (Your call; see section 8.)

---

## 3. Correct key structure

### 3.1 Repository structure (clean, minimal, one convention)

Keep the current `backend/` + `frontend/` split, but clean the internals. No dead code, no duplicate implementations, no slop.

```
Qrouter/
  backend/
    src/
      server.ts
      app.ts                       # build app, mount routers (testable)
      config/                      # env parsing + validation (fail fast), prisma singleton
      middleware/                  # auth, tenant, rbac, validate, error, request-id
      modules/<domain>/            # one bounded context per folder; routes + service + types
        customers/ services/ tariffs/ billing/ payments/ networking/ radius/
        ticketing/ scheduling/ inventory/ crm/ portal/ administration/ api-keys/ audit/ notifications/
      integrations/                # adapters: nas (mikrotik; radius; others later), payments (mpesa...), sms, email, acs
      database/                    # seeds only
    prisma/
      schema.prisma
      migrations/                  # real committed Prisma migrations (not db push only)
    tests/                         # unit + integration; no test = not done
  frontend/
    src/
      app/                         # router, providers, minimal app shell
      features/<domain>/           # minimal UI per domain
      shared/                      # tiny ui kit, api client, generated types, lib
      DESIGN.md                    # minimal-UI direction (antislop direction source)
  docs/
  DESIGN.md                        # project-wide minimal-UI direction
```

### 3.2 Naming + data conventions (zero slop)

- **Money:** integer **minor units** (e.g. cents) + ISO `currency` on every monetary row. Never `Float`. One `Money` type. Rounding explicit. (Current Qrouter uses `Float` + hardcoded KES; this is a known defect.)
- **Ids:** UUID string `id`. One convention. No mixing `organizationId`/`orgId`. No `nasId` vs `nasDeviceId`. No `assignedTo` vs `assignedToId`.
- **Timestamps:** ISO-8601 UTC. `createdAt`, `updatedAt`. No string dates for money periods.
- **Enums:** single canonical spelling. e.g. `CANCELLED` (not `CANCELED`), `nasDeviceId`, `organizationId`. No frontend type drift vs DB.
- **Tenancy:** every row scoped by `organizationId`; service code filters by it; no trusting client header on public routes. Splynx `partner_id` + `location_id` added in later phase. `onDelete` explicit. No `organizationId` mass-assignment. No secret in any read DTO.
- **Auth/session tokens:** `crypto.randomBytes`, never `Math.random`. Secrets in env only, never stored plaintext where avoidable, never returned.
- **Serialization:** BigInt-safe. No `dataUsed` BigInt leaking to JSON; expose as string/safe integer. No `password`, `secret`, `keyHash` in responses.
- **Structure per module:** `routes` (thin) -> `service` (logic) -> `repository`/Prisma. Validation at the edge. Typed DTOs shared frontend/backend. No `data: req.body` mass assignment. No `Promise<any>`.
- **No slop:** no `TODO/FIXME` shipped as "done", no `coming soon` counted as complete, no nonfunctional controls, no fabricated data, no unused deps/files, no duplicated logic, no undefined CSS classes, no missing assets, no missing `nginx.conf`, no stale docs. README says exactly what works and what is planned. Honest `not measured`/empty states.

### 3.3 Canonical core data model (key structure)

Phase-0/1 entities first; later phases extend. Names aligned to Splynx semantics but kept minimal.

**Tenancy & identity:** `Organization` (partner/tenant; currency, tax rate, locale, timezone, status), later `Partner`, `Location`; `User` (customer + staff in one table; nullable unique phone/email; **password hashed, nullable only if truly no-password flow removed**, role, status, org); `Role` + `Permission` (real RBAC; no dormant tables); `ApiKey` (hashed, scoped, expiring); `AuditLog`; `Session` separate from service usage (auth session vs internet session named distinctly).
**Catalog:** `Tariff` (replaces `Plan`; types: internet/voice/recurring/one_time/bundle; price minor-units; speed down/up; data cap; billing type recurring/prepaid; setup/cancellation fees; tax; discount; period; recurrence) ; later `Bundle`, `FUPPolicy`, `CapPolicy`, `CapTopup`, `VoiceRate`.
**Customer & service:** `Customer` (=`User` role customer + CRM fields + status new/active/blocked/disabled + billing config + linked accounts + contacts + labels); `Service` (type internet/voice/recurring/one_time/bundle; status; tariff; quantity; unit price; period; discount; router/IP/MAC binding for internet); `Contact`, `CustomerDocument`, `CustomerNote`.
**Billing:** `Invoice`, `InvoiceItem`, `ProformaInvoice`, `CreditNote`, `Quote`, `Transaction` (debit/credit; tax; category; period), `Payment` (method; status; currency minor-units; receipt; void; refund; idempotency key; verified amount), `PaymentMethod`, `Tax`, `TransactionCategory`, `Wallet`, `WalletTransaction`, `PrepaidCard`, `PaymentStatement`, `RecurringJob`. 
**Vouchers / hotspot:** `Voucher` (one canonical model; batch; plan/tariff; expiry; redeemed; amount; code; atomic redeem). 
**Networking:** `Nas` (Router; type; host; secret hashed; sector; auth/accounting method; pool ids; location; active), `RadiusAccounting`, `RadiusNas`, `IpPool`, `IPv4Network`/`IPv4Address`, `IPv6Network`/`IPv6Address`/`DelegatedPrefix`, `NetworkSite`, `NetworkSector`, `NetworkAlert`, `MonitoringDevice`, `Cpe`. 
**Service usage:** `UsageSession` (renamed from `Session`; NAS session; bytes in/out safe integer; start/end; status; token hashed). 
**Support & field:** `Ticket`, `TicketMessage`, `TicketStatus`/`TicketType`/`TicketGroup`, `Project`, `Task`, `Workflow`, `Checklist`, `Worklog`, `Team`. 
**Inventory:** `Product`, `Stock`, `InventoryItem`, `Supplier`, `Vendor`, `SupplierInvoice`, `Location`. 
**Notifications:** `NotificationTemplate`, `Notification`, `NotificationLog`. 
**Platform layer (second revenue layer, kept separate):** `PlatformSubscription`, `Entitlement`, platform billing; never mixed with ISP-to-customer billing. (Currently absent; planned.)

### 3.4 API structure

Single versioned base `/api/v1`. Thin controllers, service layer, typed DTOs, `{ data }` / `{ error }` envelope, real HTTP codes, `request-id`, pagination, search/order, custom-field passthrough, idempotency keys on payment/webhook. Public `/api/v1/public/*` separated from authed; **tenant always resolved server-side**; webhook routes excluded from tenant-400 but verified (signature + org resolution), not blindly trusted. Audit on every state change. Real OpenAPI generated from code. (Current Qrouter has unversioned `/api`, mixed envelope, `resolveTenant` applied to `/api` including public + webhook routes, which breaks production callbacks; known defect.)

---

## 4. Zero slop

### 4.1 What we will not ship
- No fabricated data: no fake stats, fake activity, placeholder names/numbers, `10K+`, `99.9%`, `+12%`, `+8%`, fake testimonials, invented features. Real data or honest empty/`[REAL DATA]`/`not measured`.
- No nonfunctional UI: no dead buttons, no-op `Filters`/`Export`/`Test connection`, no `coming soon` tab counted as done, no `handleSave` toast-only, no notification dot with nothing behind it, no search that does nothing.
- No dead code: no unused deps, no duplicate implementations (e.g. two MikroTik services, duplicated pagination, duplicated session creation, duplicated token generation), no unused exports, no empty stubs.
- No slop styling: no undefined CSS classes, no missing assets (`wifi-icon.svg`, `public/`, `nginx.conf`), no inconsistent naming, no type drift, no hardcoded brand/support in a hardcoded way when it should come from settings.
- No broken builds/tests: `tsc` clean, tests green, no skipped checks, no claiming tests pass when not run, no `not measured` shown as measured.
- No slop docs: README matches reality, no stale admin passwords, no `Phase 3+` counted as built, no `coming soon`, no `not claims` confusion.
- No security slop: no `Math.random` tokens, no unauthenticated payment callbacks, no unverified payment amounts, no replay holes, no `password`/`secret` leaks, no mass assignment, no public tenant spoofing, no plaintext NAS secrets where avoidable, no `JWT_SECRET` placeholders in real configs, no `X-Organization-ID` trust.

### 4.2 antislop + Delivery Gate
`antislop` core + all five skills are installed globally (OpenCode + shared `~/.agents/skills`), mode `during`. Every UI deliverable ends with antislop's mandatory PASS/FAIL Delivery Gate (Hard Gate, Purpose-Gate, Liveliness, Craftsmanship + consistency), evidence-backed, no FAIL shipped. Real run + click-through evidence required. Antislop filters; it does not invent direction; `DESIGN.md` supplies it.

### 4.3 Minimal UI, made a global rule
You asked for minimal UI as a global rule. Applied two ways (this session), honestly scoped:
- **`~/.config/opencode/AGENTS.md`** (global OpenCode rules; harness confirmed it loaded): minimal UI always; fewest elements; no decoration; no slop; no fake data; every element functional; real loading/empty/error; keyboard + contrast; calm; match project style; honor antislop + per-project `DESIGN.md`. This covers every project under this agent.
- **Current AionUi/OpenCode assistant rule** (`aionui-config`, read empty, wrote, read back, 798 chars): same minimal-UI rule. **Saved and read back; applies to new conversations created from this assistant; does not change the currently running conversation.** (This conversation already has it injected live.)
- Not claimed: this does not retroactively change other assistants or other agents you use elsewhere. Per-project `DESIGN.md` still supplies direction. 

A project-level `DESIGN.md` for Qrouter (minimal UI baseline) will be created in Phase 0. Persisted across projects is the global rule; direction is per project.

---

## 5. What is wrong today (so "correct direction" is concrete)

High-level; full list in section 9. Today Qrouter has real foundations but heavy slop and broken paths: production multi-tenancy breaks (`NODE_ENV=production` requires org header; frontend never sends it; subdomain check not stripped; `resolveTenant` blocks public + M-Pesa + RADIUS webhooks); `NODE_ENV=production` + no org header => 400; login itself blocked in production; **phone-only customer login, no password**; `GET /api/admin/users` **returns `password`**; `GET /api/sessions/token/:token` **no auth returns user incl password**; **mass assignment** `PUT /admin/plans/:id`; **Math.random** session tokens; **M-Pesa callback unauthenticated, amount unverified, replayable, `amount` caller-set not `plan.price`**; **M-Pesa path does not provision NAS**; **`nasService.grantAccess` swallows failures**; **no RADIUS auth server**, RADIUS org from body + optional secret; **`cancelSubscription` non-immediate re-sets ACTIVE; `cancelledAt` ignored; renewal not gated on `isRecurring`**; `nextInvoiceNumber` `count+1`; `payInvoice` non-atomic + uncapped; **BigInt JSON serialization 500s**; money `Float`; hardcoded KES; **production-impossible NAS types with no adapter**; frontend type drift; **nonfunctional UI** (settings `handleSave`, test-connection, search, export, notification bell); **hardcoded/fake dashboard**; **`coming soon`**; **dead code**; **duplicate MikroTik**; **no tests**; **no migrations**; **stale docs**; **uncommitted work + wrong branch**; many schema-present-but-no-API models. 

These are not "polish". They are why "no goal achieved". Phase 0 exists to remove them.

---

## 6. Phased roadmap (blueprint)

Principle: **foundation first, no slop, shippable slice per phase, verified per phase, minimal UI, Delivery Gate per UI.** Nothing counts as done until it runs, is tested, and has no slop. Phases are dependency-ordered; later phases don't start on a broken foundation.

### Phase 0: Reset + foundation (this step)
- Create a clean branch/worktree `feat/foundation`; preserve current work; no wiping.
- Pick canonical direction + stack; write this roadmap; project `DESIGN.md` (minimal UI); global minimal-UI rule (done); antislop `during` (done); README honest.
- **Clean data model**: rebuild Prisma schema to section 3.3 subset for Phase 1; integer minor-units money + currency; canonical enums/naming; explicit relations/onDelete; **real committed migrations** (drop `db push`-only); remove dormant models or implement them (no silent schema-only); single shared Prisma client.
- **Remove slop**: delete dead code + unused deps + duplicate impls; no undefined CSS; add missing assets (`frontend/public`, `wifi-icon.svg`, `nginx.conf`); fix type drift; `CANCELLED`; `nasDeviceId`; safe BigInt; no secret leaks.
- **Fix known bugs** in section 9 at least to a safe baseline: tenant resolution (don't block public/webhook; verify org membership; strip port; no production 400 for legitimate public/webhook; org resolution from data for callbacks); secure tokens; no password leaks; no mass assignment; payment amount verified; payment callback auth + idempotency + replay safety; provisioning failure not silently success; cancellation correctness; invoice numbering safe; atomic payment.
- **Engineering baseline**: strict TS; lint; unit + integration tests + `npm test`; CI; env validation; error handling; logging; seeds safe; no placeholder secrets; honest docs. `tsc` + tests green. Nothing claimed done unproven.
- **Minimal UI baseline**: remove fake data + nonfunctional controls; real loading/empty/error; dense minimal shell; real dashboard (no hardcoded activity); settings actually persist; branding real; one tiny shared UI kit.

### Phase 1: Core kernel
Real multi-tenant org (+ partner/location later); **auth + RBAC** (no phone-only; real roles incl technician/support/agent reachable; `Role`/`Permission` used; admin user management; 2FA optional); admin minimal UI; **audit** read API; organization admin; system config. Verified end to end.

### Phase 2: Customer + service + tariff (CRM core)
Customer full profile + status + billing + linked accounts + contacts + documents + notes + custom fields; **Tariff** five types + CAP; **Service** internet/voice/recurring/one-time/bundle + status + period + discount + router/IP/MAC binding; pending services; change tariff; minimal CRM UI; service lifecycle real. Splynx `Customer*`, `Service*`, `*tariff`.

### Phase 3: Billing & payments (Finance) - the heart
**Recurring + prepaid** correctly; billing day; pro-rata; cancellation/activation fees; contract + auto-renew; discounts; **invoice + items + proforma + credit note + quote**; **transactions**; tax + currency (multi-currency); **payment** correctness (verified amount, idempotency, void/refund, safe receipt); **payment methods + gateways** (M-Pesa Daraja correct incl. callback + query + no-NAS-gap + production tenant-safe callback; add a couple verified adapters); **wallet + auto-pay**; **prepaid cards / vouchers**; **bank reconciliation**; **scheduled billing correctness** (fix cancel/cancelledAt/isRecurring); customer financial view; notifications; (accounting sync hook). Keep **Qrouter platform layer separate**.

### Phase 4: Networking (OSS) - Splynx-grade
**RADIUS server** (auth + accounting + blocking + speed + realms + NAS + secrets + org resolution safe); replace `session` provisioning gaps; provisioning failure not silent; **NAS/Router** full CRUD + types honest; **MikroTik adapter** correct + cleanup on revoke; data-cap + **FUP** + **CAP + top-ups**; bandwidth (speed/guaranteed/aggregation/burst/priority); traffic accounting safe integers; **IPAM** IPv4/IPv6 + pools + delegated + sites + sectors; **network sites/maps**; **monitoring** (SNMP/PING/SSH + alerts + notifications + backups + change control); safe `UsageSession`; **TR-069/ACS** hook; **CPE**. MikroTik stays first adapter; honest `UnsupportedNas`; no advertised-but-unsupported types.

### Phase 5: Ticketing + field services + inventory
**Ticketing** full (status/type/group, assign, messages + attachments, internal notes, inboxes, automation, SLA, linked task, feedback, notifications). **Scheduling** (projects, tasks/work orders, workflow, calendar, maps, checklists, worklogs, teams, inventory link). **Inventory** (products, items, barcode/serial, multi-location stock, suppliers/vendors + invoices, sell, rent, low-stock, returns, links). Real UI.

### Phase 6: Portal + API + extensibility + platform layer
**Customer portal** (real customer auth; services/billing/pay/tickets/docs/usage; linked accounts; ordering; ACS hooks); white-label ready; **Open API v1** (keys + scopes + real auth, OpenAPI, search, custom fields, file upload, **webhooks signed + retried**, **hooks**, custom modules/add-ons, CDR import, logs, rate limits); **audit**; **notifications** (SMS/email real adapters); **Splynx MCP**-style tooling optional. **Platform (second revenue layer)**: org subscriptions + entitlements + trial/renewal/grace/suspension + server-side enforcement + platform admin + separate billing. (Currently planned/not implemented; explicit.)

### Cross-cutting (every phase)
Minimal UI + Delivery Gate; no slop; tests; security; multi-tenant correctness; audit; docs honest; migration safety; real states. 

---

## 7. API + naming cheat sheet (canonical)

- Base `/api/v1`. Public `/api/v1/public`. Webhook `/api/v1/webhooks/<provider>` (verified, idempotent, org-resolved, not tenant-400-blocked).
- `organizationId`, `nasDeviceId`, `customerId`, `serviceId`, `tariffId`, `invoiceId`, `paymentId`, `sessionToken`(hashed), `orderId`. 
- `CANCELLED`, `PAID`, `VOID`, `OVERDUE`, `OPEN`, `DRAFT`, `REFUNDED`, `ACTIVE`, `BLOCKED`, `DISABLED`, `NEW`. 
- Money `*_minor` integer + `currency`. No `Float`. 
- No `password`/`secret`/`keyHash` in responses. 

---

## 8. What I need from you (short)

Default I will proceed on if you say "go", but flagging decisions that change scope/structure:

1. **Scope of parity:** "work exactly as Splynx" full core parity (section 2, phased) vs. a prioritized subset? And do you want Splynx **paid add-ons** or **separate products** (ACS/TR-069, Powerlynx hotspot, Whalebone, ERP connectors, MCP, VoIP/voice) or are core phases enough?
2. **Region:** keep Qrouter **Kenya-first** (KES, M-Pesa, Africa's Talking, +254, MikroTik hotspot) as defaults *and* match Splynx globally (multi-currency, pluggable payments/NAS, partner/location), or go Splynx-global with Kenya as an adapter? Current code is Kenya-coupled.
3. **Rebuild vs. clean in place:** confirm new clean branch `feat/foundation` (default) vs. rebuild inside `feat/vouchers`. Confirm I must **preserve** your uncommitted changes and not wipe anything.
4. **Minimal UI baseline:** confirm (or adjust) the global rule text applied; any brand colors/fonts/direction for `DESIGN.md`, or keep it calm/neutral minimal (default)? Antislop needs `DESIGN.md`; it does not pick colors itself.
5. **"Platform layer":** keep your two revenue layers (ISP billing + charging ISPs for Qrouter, platform subscriptions + entitlements) as Phase 6 (default), or drop it to pure Splynx parity?
6. **Approval to proceed to Phase 0 code** after this roadmap.

---

## 9. Known defects in current code (to eliminate; verified by reading, not all runtime-tested)

Grouped; full source-cited list preserved. Highlights:

- **Production/tenant breakage:** `resolveTenant` on all `/api`; production requires org + no frontend header => 400; admin login blocked in production; subdomain check not port-stripped; no org membership verify on public; `X-Organization-ID` spoof; `resolveTenant` blocks M-Pesa callback + RADIUS in production; RADIUS org from body; dev fallback.
- **Auth/secrets:** phone-only customer login; no password; `GET /api/admin/users` returns `password`; `GET /api/sessions/token/:token` no-auth returns user incl password; `Math.random` session tokens; plaintext NAS `password`/`secret`; `JWT_SECRET` placeholder; no revocation; `organizationId` mass-assignment; `PUT /plans/:id` mass assignment; `PUT /profile` no audit; `TECHNICIAN`/`SUPPORT` unreachable; `ADMIN_ROLES` vs backend mismatch; `Role`/`Permission` unused; no user mgmt.
- **Payments:** M-Pesa `amount` caller-set not `plan.price`; callback unauthenticated; no amount re-verification; no replay/idempotency; no `querySTKPushStatus` in callback; dev mock auto-success; M-Pesa path no NAS provisioning; `Payment` `Float` no currency; `mpesaReceiptNumber` reused; no refund; `CANCELLED` vs `CANCELED`; `VOUCHER` unused; no-NAS on `/public/connect`; `nasService.grantAccess` swallow; voucher rollback not triggered on NAS failure; session creation duplicated/inconsistent; `PaymentStatus.REFUNDED/CANCELLED` unused; `payInvoice` non-atomic + uncapped; `nextInvoiceNumber count+1`; no idempotency.
- **Billing correctness:** `cancelSubscription` non-immediate re-sets `ACTIVE`; `cancelledAt` ignored; renewal not gated `isRecurring`/`cancelledAt`; `SubscriptionStatus.EXPIRED`/`InvoiceStatus.OVERDUE/DRAFT` never set; `taxRate`; money `Float`; hardcoded KES; `round2` app; `processDueSubscriptions` no per-org currency.
- **BigInt/serialization:** `Session.dataUsed`, `RadiusAccounting.*Octets`, `NasSession.dataUsed` BigInt -> `JSON.stringify` throws -> 500; no serializer; frontend expects number.
- **Network:** only MikroTik adapter; `UBIQUITI/CISCO/RADIUS/OTHER` exposed unsupported; no NAS edit/delete; no RADIUS auth; `RADIUS_SECRET` optional; `RadiusNas` no route; no data-limit enforcement; `dataLimit` free-form; `speedLimit` string; `disconnect` no `dbSessionId` from UI; no `NasSession` population; duplicate MikroTik impl (`mikrotikService.ts` dead); `NasDevice` secrets plaintext.
- **Slop/nonfunctional UI:** fake `DashboardOverview` stats + activity; `+12%`/`+8%`; hardcoded system status; `SettingsPage` `handleSave` toast-only; test-connection toast-only; `coming soon`; `coming soon...`; `handleSave` no persistence; search no-op; `Filters` no-op; `Export` no-op; `MoreVertical` no-op; `PaymentsManagement` hardcoded `📱`; `totalRevenue` page-only; `Plan deleted` vs soft-delete; `CustomerPortal` hardcoded brand/support; `input-field` undefined; `status-*` undefined; `loadBrand` hardcoded `/api`; `connected` despite no provisioning; `formatCurrency` hardcoded KES; `userAPI` unused; unused deps; unused exports; `subscriptionPagination` unused; `setSelectedUser` unused.
- **Type drift:** `Ticket`, `Session.SUSPENDED`, `nasId`, `Payment.currency/transactionId/notes`, `Plan.speedUp/Down`, `/me` `isActive`, `User.username`, `AuthState`, etc.
- **Missing CSS/assets/config:** `.input-field`, `status-*`; missing `frontend/public`, `wifi-icon.svg`, root `nginx.conf`, `frontend/public`; compose `nginx.conf` ref; `docker-compose` `JWT_SECRET` placeholder; `nginx.conf` `./nginx.conf`.
- **Dead code/dup:** `mikrotikService.ts`; `scopeToOrganization` unused; `bcrypt` unused in `public.ts`; duplicated `paginate`/`STAFF_ROLES`/`isStaff`; duplicated session creation; duplicated token gen; `PrismaClient` many times; many `Phase 3+`/`coming soon`; `.env.example` placeholders; no `test`; `test-setup.js` unwired; `dist` stale.
- **Stale docs/config:** `quick-start` admin123; `DEPLOYMENT` admin123; seed `Checkmate123!` hardcoded env ignored; `quick-start` "minor TS issues"; `README` says `MIT` etc.; `docker-compose` redis unused; `REDIS_URL`; `.env` not tracked (fine) but `.env.example` `Phase 3+`; `nodemon` no config; `start-dev.js`.
- **Schema-present-not-implemented (no slop means implement or remove):** `Ticket*`, `NetworkAlert`(read), `UsageAlert`, `Notification*`, `NasSession`, `RadiusNas`(no route), `ApiKey`, `TwoFactorAuth`, `SystemConfig`, `Role`, `Permission`, `Subscription` admin reads, `InvoiceStatus`, etc.
- **Git/working-tree hygiene:** currently on `feat/vouchers` with 16 uncommitted + 1 untracked; not wiped by me. 

---

## 10. Verification (no slop, evidence)

Per phase and before delivery: clean `tsc`; `npm test` (unit + integration vs real Postgres); `npm run build`; app **runs**; `prisma migrate` applies; no undefined CSS/assets; no dead code; no fake data; no nonfunctional UI; no secret leaks; no `Math.random` tokens; no BigInt crash; no mass assignment; payment amount verified; callbacks authenticated + idempotent; tenancy enforced server-side; audit written; **antislop Delivery Gate PASS with evidence**; **click-through recorded**; minimal UI confirmed; README matches; honest "not measured"/empty states. **Not claiming production-ready.** Nothing is "done" that isn't run, tested, and slop-free.

---

## 11. Decisions I'm making (so it's not ambiguous)

Unless you override in section 8:
- Correct direction = clean foundation + Splynx-semantics parity, phased, minimal UI, zero slop. Not a cosmetic patch. Not a literal pixel/feature copy of Splynx's private implementation; match verified public structure + behavior. 
- Keep current stack (Node/TS + Express + Prisma + Postgres + React/Vite/Tailwind), add tests + migrations + strictness. 
- Keep `backend/` + `frontend/`, clean internals to section 3. 
- Money = integer minor units + currency. Canonical naming + enums. Server-side tenancy. 
- Kenya pieces (M-Pesa/MikroTik/KES/+254/Africa's Talking) = adapters + defaults, not core coupling; core matches Splynx. (pending your section 8 answer)
- antislop global + `during`; minimal UI global rule applied; per-project `DESIGN.md`. 
- Rebuild on clean branch; preserve all your work; no history rewrite; no wipe. 
- I will not claim anything built until it runs + tests + no slop. 

**Next:** your section-8 answers, then Phase 0 on `feat/foundation`.
