# Legal launch inputs — status and open questions

Scope decided 2026-09-23 by the product owner, updated 2026-12-13: **EU
market only, seller is SMART SOLUTIONS, storitve in razvoj, d.o.o. (Slovenia),
auto-renewing subscriptions via Paddle as Merchant of Record, 14-day
refund for any reason (2026-12-14) plus the statutory cases.** The five pages in `backend/legal/*.html` are full drafts
written for that scope. They are drafts for a lawyer's review, not reviewed
legal text.

**Production checkout stays refused (`POST /api/billing/paddle/checkout` → 503) until
`LEGAL_DOCS_VERSION` is set in production to something other than `"draft"`
— enforced in code.**

## 1. Decisions already made (reflected in the drafts)

- Company: SMART SOLUTIONS, storitve in razvoj, d.o.o., Kamnica 11B,
  1262 Dol pri Ljubljani, Slovenija, VAT SI98748092.
- Governing law: Slovenia, with the mandatory consumer protection of the
  consumer's EU country of residence preserved.
- Payment: Paddle (Paddle.com Market Ltd.) is the reseller and Merchant of
  Record for every order: it invoices the buyer, takes the payment, charges
  and remits VAT, handles payment questions and refunds. Prices
  (9.90 / 49.90 / 89.90 EUR) are stated as VAT-inclusive final prices.
- Subscription (terms §4, cancellation page): renews automatically for the
  same period until cancelled; cancel any time in the app (Paddle's portal),
  access lasts to the end of the paid period; failed renewal → retries and
  up to 7 days of access; a price change applies only from a renewal
  announced by email at least 30 days ahead.
- Right of withdrawal (owner, 2026-12-14): **not waived.** Any payment —
  the first one or a renewal — can be refunded in full within 14 days, for
  any reason (terms §6, refunds page); Paddle requires a refund period of at
  least 14 days anyway. There are no consent checkboxes at checkout; the
  subscription screen says that subscribing accepts the terms and links the
  terms and refunds pages.
- Refunds after 14 days: only the statutory cases (non-conformity not fixed
  in a reasonable time, duplicate charge, account blocked through no fault
  of the user / service shut down).
- Complaints answered within 8 working days; no ADR provider recognized
  (statement + pointer to the gov.si list).
- Purchase records retained 10 years (Slovenian VAT act) — in privacy.html.
- Supervisory authority named: Informacijski pooblaščenec RS.

## 2. Placeholders the owner must fill in (`[[...]]` in the HTML)

- [ ] `matična številka` — `terms.html`, `contact.html`.
- [ ] Registering court / authority — `contact.html`.
- [ ] Share capital (`osnovni kapital`) — `contact.html`.

`grep -rn '\[\[' backend/legal` must return nothing before sign-off.

## 3. Questions for the lawyer / accountant

1. **Language.** ZVPot-1 requires Slovenian in dealings with consumers in
   Slovenia. Available in Slovenian: all five documents (`/sl/<slug>`,
   `backend/legal/sl/`) and the app interface, including the subscription
   screen; Paddle's checkout and receipts come in the buyer's language.
   Machine-assisted translation — needs a native legal proofread.
2. **VAT and invoices.** With Paddle as Merchant of Record, Paddle charges
   and remits the buyer's VAT and invoices the buyer; the company invoices
   Paddle once per payout (B2B). Confirm this is how the company must book
   the income, and that no OSS registration is needed.
3. **Fiscal verification (ZDavPR).** Confirm that sales through Paddle as
   reseller do not fall under "davčno potrjevanje računov" for the company.
4. **Registered activity.** Does the company's registered activity
   (SKD code) cover developing and licensing digital educational content,
   or must a code be added? Paddle's seller review may ask the same.
5. **Acceptance and pre-contract information** — is the line under the
   «Оформить» button («Оформляя подписку, вы принимаете Условия…») enough
   to accept the terms, together with what Paddle's checkout shows? Does
   the auto-renewal need a reminder email before renewals (some EU
   countries require one for yearly renewals)?
6. **Minors' data.** The service stores data about children (entered by
   parents/specialists), including optional health-related notes under
   explicit consent. Is the current privacy wording and consent mechanism
   sufficient, and is a DPIA needed?
7. **Account deletion** is currently soft-delete only (see
   `docs/commercial-launch-runbook.md` §6). Confirm this is acceptable for
   GDPR erasure requests, or it must become a hard delete (minus the
   10-year purchase records).
8. **Liability and content-change clauses** (terms §7, §9) — acceptable
   under Slovenian consumer law?

## 4. Data processors / DPA

- [ ] Resend (US) — transactional email. DPA + SCCs.
- [ ] Paddle (UK) — payments, Merchant of Record; independent controller
      for purchase data. Paddle's standard terms/DPA.
- [ ] Anthropic (US) — "Анализ прогресса", de-identified statistics only.
      DPA + SCCs.

## 5. Sign-off

Once §2 is filled and §3 answered (and the drafts adjusted), set
`LEGAL_DOCS_VERSION` in Railway → `mirocard-backend` → Variables to the
approval date (e.g. `2026-10-15`). That unblocks production checkout; the
version is printed at the bottom of every legal page.
