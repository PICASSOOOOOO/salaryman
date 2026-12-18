# SALARYMAN: cash-out to real money (plan, Dec 18, 2026)

## The owner's rules (user, Dec 18, 7:15 PM) — these override anything below
- **Only EARNED ƒ can be cashed out**: wages, jobs and other money a player earned by working. Never grant ƒ
  (staff and tester grants) and never Pablo Corp / house money.
- **It goes through a legitimate company's payroll system**, not a plain transfer: the player is paid as a worker, and
  a **1099 is issued in the US**, or whatever the player's country requires elsewhere.
- **The payroll is the employer's, not ours** (user, 7:16 PM: "depends on that legit company that they worked for; we don't get involved; we just want the system in place"): a player's earned ƒ is owed by the org they worked for. salaryman keeps the record (who earned what, from which org, when) and hands the employer a cash-out request and an export for *their* payroll; the employer pays the player and files the 1099 or local forms. salaryman never pays out or files. (The provider list below is only a suggestion for employers.)
- Providers an employer might use: a contractor-payroll service that files 1099-NEC in the US and
  handles local tax forms abroad (for example Gusto for US contractors, Deel or Remote for international). Stripe
  Connect alone does not run payroll; Stripe Connect can still be the rail if the chosen provider pays through it.
- So section 1 below changes: withdrawable = EARNED ƒ (tagged EARNED in `data/fiat-ledger.ts`), not dev tokens.

The user said yes to cash-out "through a legit company" (Stripe). This is the plan. **Nothing here is built for the
sim yet, no Stripe objects were created and no keys were touched.** Everything below runs in Stripe **test mode**
until the user has read this and checked it by hand.

## What already exists (found while reading the code)
The app already has Stripe Connect cash-out, outside the sim (`artifacts/api-server/src/routes/stripe.ts`):
- `POST /stripe/connect/onboard` creates a Stripe **Express** account for the player and sends them to Stripe's own
  onboarding (Stripe does identity checks, tax forms and the bank account: we never see bank details).
- `GET /stripe/connect/status` reads whether payouts are enabled.
- `POST /stripe/connect/cashout` takes ƒ from the app wallet and sends a Stripe **transfer** to the player's Express
  account: ƒ1,000 = $1, **5% fee**, **minimum ƒ5,000 ($5)**, idempotent per request id, locked per user.

**Flag for the user (needs a decision before anything goes live):** that route counts *earned* ƒ as cash-out eligible
(`CASHOUT_ELIGIBLE_KINDS` includes wages, world jobs, sales, rewards, income, payroll), not just ƒ bought with real
money. That means money the game hands out could leave as real dollars, paid from the business's Stripe balance.
Your rule for the sim (Dec 17: "keep track of which fiat is ours and which is real money") is that only dev-token ƒ
can leave. Recommendation: make the app route match, eligible = completed top-ups only.

## The sim's cash-out (proposed)
1. **What can leave:** only DEV TOKENS ƒ (real money brought in at the Banco Ombra teller), never EARNED or HOUSE ƒ.
   The sim already tags every ƒ by source (`data/fiat-ledger.ts`) and the server knows what crossed in
   (`simDevTokensMoved`). Withdrawable = dev tokens brought in − dev tokens already taken out, capped by what the
   player holds in the bank.
2. **Where:** the Banco Ombra teller, a new CASH OUT · REAL MONEY row, and the MONEY view in TERMINAL LINK
   (it already shows WITHDRAWABLE and "CASH-OUT: NOT OPEN YET").
3. **How it moves:** the sim sends the ƒ back to the app wallet (the reverse of "bring them in", one guarded server
   step, `simDevTokensMoved` goes down), then the existing `/stripe/connect/cashout` pays it out. One path to Stripe,
   no second payout code.
4. **Rates:** ƒ1,000 = $1, 5% fee, minimum ƒ5,000, as the app route already has. The fee covers Stripe's own costs
   (Connect Express has a monthly active-account fee and a per-payout fee; check current Stripe pricing).
5. **Ledger:** every cash-out is a `fiat_cashout` bank row with its request id; the sim's MONEY REPORT (owner only)
   adds REAL MONEY OUT next to REAL MONEY IN.
6. **Safety:** idempotency key per request (already there), per-user lock (already there), a daily cap per player
   (proposed ƒ100,000 = $100) and the owner's MONEY REPORT showing every payout.

## Before live (the user's check)
- [ ] Decide the eligibility rule for the app route (recommend: real-money top-ups only).
- [ ] Confirm the 5% fee, ƒ5,000 minimum and a daily cap.
- [ ] Run the whole flow once in Stripe test mode: onboard a test Express account, bring dev tokens into the sim,
      take them back out, see the test transfer in the Stripe dashboard.
- [ ] Legal and tax: paying users real money can carry obligations (terms of service, 1099 reporting in the US,
      country limits). Stripe Express handles KYC and tax forms, but the terms are the business's call. I am not a
      lawyer; this is worth a short check with one.
- [ ] Only then switch the sim's CASH OUT row on, behind the PTU-only flag first.
