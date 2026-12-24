# Spec: Lahjoita — MobilePay online donation

> **Pattern**: [The Spec](https://asdlc.io/patterns/the-spec) — Living document, permanent source of truth.
> **Status**: `Active`
> **Last updated**: 2026-12-24

---

## Intent

The `/lahjoita` short link sent donors to the party's card and bank form: several steps, and the
site never learned whether a payment went through. It now opens a donation page that starts a
Vipps MobilePay ePayment to the support association, Digitaalisen itsenäisyyden puolesta ry. The
donor picks an amount on the page and MobilePay opens with that amount filled in. The webhook
confirms the payment and MobilePay shares the payer's name, so every confirmed donation has a known
giver for the 6 000 € cap and the 2 000 € disclosure threshold of the Act on a Candidate's Election
Funding (273/2009).

The flow reuses the sign-adoption ePayment client and settle step
([sign-adoption § MobilePay online](../sign-adoption/spec.md)). The party form stays on the page as
the card and online-bank option for donors without MobilePay.

---

## Scope

### In scope

- Short link `GET /lahjoita`: counts the click (target `form`, as today), then 302 to `/fi/lahjoita/`
  with the query string kept.
- Direct amount link `GET /lahjoita?summa=N`: with a valid N and online mode on, creates the
  payment and 302s straight to MobilePay (target `direct`); a link-preview bot, an invalid N, online
  mode off or a MobilePay error or 8 s timeout get the page instead, with `?summa` kept.
- Short link `GET /lahjoita/puolue`: counts the click (new target `party`), then 302 to the party form
  (`DONATE_URL`). Replaces `/lahjoita` wherever the site links to the party form.
- Donation page in three locales: `/fi/lahjoita/`, `/sv/donera/`, `/en/donate/`.
- No banner: the page has no hero image or hero text (`PageLayout` variant `bare`); the h1 and the
  amounts come right under the site header, so the pay button is on the first screen on every device.
  The first plate is sand like the header, because the desktop wordmark hangs below the header bar.
- Amounts: buttons 10, 30 and 100 €, 30 € selected on load; an own-amount field for whole euros
  10–1 000. `?summa=N` selects N (a button, or the own-amount field) when N is valid.
- `POST /api/lahjoita` creates the payment and returns `redirectUrl`; `GET /api/lahjoita` answers
  `{enabled}`; `GET /api/lahjoita?maksu=<reference>` answers the state and settles.
- Webhook dispatch: `POST /api/adoptoi/mobilepay` (the one registered webhook) settles a
  `lahjoitus-` reference as a donation and an `adoptoi-` reference as a sign adoption.
- D1 table `donations`: one row per confirmed (captured) payment.
- Owner CLI `npm run donations:list`: confirmed donations, newest first, and a total per payer
  across donations and approved sign adoptions, flagged at 2 000 € and above 6 000 €.
- Fallback when online mode is off or fails: MobilePay 46492, bank transfer, the party form.
- Privacy notice (fi/sv/en): payer name, amount and time stored; retention.
- `DonationMethods`: the MobilePay button goes to the donation page; the party button to
  `/lahjoita/puolue`. Campaign finance spec updated to match.

### Out of scope

- `/mp`: keeps its 302 to MobilePay box 46492 (printed QR codes).
- Recurring or monthly donations.
- Direct amount links in sv or en: `/lahjoita` is the Finnish short link.
- Feeding confirmed donations into the campaign finance figures; they stay manual.
- Campaign attribution (UTM) on donation rows; the click counter covers campaign links.
- Company donations: MobilePay ePayment payers are private persons.
- Sign-adoption behaviour beyond moving shared code.

---

## Flow

```
GET  /lahjoita                       count click (form) → 302 /fi/lahjoita/?<query>
GET  /lahjoita?summa=N               valid N, online, not a bot: count click (direct), create payment
                                     → 302 redirectUrl; otherwise as GET /lahjoita
GET  /lahjoita/puolue                count click (party) → 302 DONATE_URL
GET  /api/lahjoita                   → {enabled}
POST /api/lahjoita {euros, lang}     → {redirectUrl} | 400 {error:'summa'} | 503 {error:'palvelu'}
GET  /api/lahjoita?maksu=<reference> → {state: paid|pending|failed}, settles a paid payment
POST /api/adoptoi/mobilepay          webhook: lahjoitus-… → settleDonation, adoptoi-… → adoption
GET  /api/lahjoita/lista             Bearer ADOPTIONS_TOKEN → {donations}, for npm run donations:list
```

- **Stateless start:** creating a payment writes nothing to D1. The reference carries what the
  return needs: `lahjoitus-<lang>-<20 random base36 chars>` (35 chars; the API allows 8–64 of
  `[a-zA-Z0-9-]`). The random part makes a reference unguessable, so the status check needs no token.
- **Payment:** `WEB_REDIRECT`, amount `euros × 100` cents, `profile.scope = "name"`, description
  `donate.paymentDescription` per locale, return URL
  `<origin><page>?maksu=<reference>`.
- **Return:** the page sees `?maksu=`, polls the status every 2 s, 15 times: `paid` → thanks state;
  `failed` → "Lahjoitus jäi kesken" with the amounts again; still `pending` → "Emme ole vielä saaneet
  vahvistusta" with no pay button, so nobody pays twice. The page drops `maksu` from the address bar
  after a final state.
- **Settle (`settleDonation`):** reads the payment from the API (never the webhook body). Failed
  states → `failed`; not yet authorized → `pending`; authorized → capture what is not captured, then
  `INSERT OR IGNORE` the row (unique `mp_reference`) → `paid`. A replay or a second settle changes
  nothing.
- **Direct link:** a GET creates a payment, so link previews would create one per share. Bots are
  sent to the page: a user agent that is empty, does not start with `Mozilla/5.0`, or names a
  crawler, preview or headless browser (`isCrawler` in `src/lib/volunteers.ts`). A preview the list misses costs one unused payment that expires; nothing is stored. The
  response is `no-store`. The return URL is the Finnish page.
- **Switch:** online mode is on when the four API keys, `MOBILEPAY_WEBHOOK_SECRET` and `DB` are set
  (the adoption's `onlineConfig`). Off → the page hides the amounts and shows the fallback.
- **Closing:** from 00:00 Europe/Helsinki on 2027-08-30 online mode counts as off, so no payment
  starts. A payment started earlier is still captured, but no row is written: the purge of that day
  has run or is about to, and an old return URL must not bring a deleted row back.

---

## Contract

```gherkin
Feature: Donate with MobilePay online

  Scenario: Short link opens the donation page
    Given a request GET /lahjoita?utm_source=ig
    When the function handles it
    Then one click is counted with target "form" and utm_source "ig"
    And the response is 302 to /fi/lahjoita/?utm_source=ig

  Scenario: Direct amount link opens MobilePay
    Given online mode is on and the user agent is a phone browser
    When GET /lahjoita?summa=50&utm_source=ig is handled
    Then one click is counted with target "direct" and utm_source "ig"
    And MobilePay is asked for a 5000-cent payment with a lahjoitus-fi- reference
    And the response is 302 to the redirectUrl, with Cache-Control no-store

  Scenario: Link preview gets the page
    Given the user agent is "WhatsApp/2.23.20.0"
    When GET /lahjoita?summa=50 is handled
    Then MobilePay is not called
    And the response is 302 to /fi/lahjoita/?summa=50

  Scenario: Invalid amount in a direct link
    When GET /lahjoita?summa=5 is handled
    Then MobilePay is not called and the response is 302 to /fi/lahjoita/?summa=5

  Scenario: MobilePay fails on a direct link
    Given online mode is on and MobilePay answers 500 or nothing within 8 s
    When GET /lahjoita?summa=50 is handled
    Then the response is 302 to /fi/lahjoita/?summa=50

  Scenario: Party short link goes to the party form
    Given a request GET /lahjoita/puolue
    When the function handles it
    Then one click is counted with target "party"
    And the response is 302 to DONATE_URL

  Scenario: Page preselects 30 euros
    Given online mode is on
    When a donor opens /fi/lahjoita/ without a query
    Then the 30 € button is selected and the pay button reads "Lahjoita 30 € MobilePayllä"

  Scenario Outline: The pay button is on the first screen
    Given online mode is on
    When a donor opens the fi, sv or en donation page on a <width>x<height> screen
    Then the amounts, the own-amount field and the pay button are visible without scrolling

    Examples:
      | width | height |
      | 320   | 454    |
      | 375   | 553    |
      | 844   | 331    |
      | 768   | 954    |
      | 1280  | 600    |

  Scenario: Query selects a preset
    Given online mode is on
    When a donor opens /fi/lahjoita/?summa=100
    Then the 100 € button is selected

  Scenario: Query fills the own amount
    When a donor opens /fi/lahjoita/?summa=50
    Then the own-amount field holds 50 and no preset is selected

  Scenario: Invalid query is ignored
    When a donor opens /fi/lahjoita/?summa=5000
    Then the 30 € button is selected

  Scenario: Preset amount starts a payment
    Given online mode is on
    When the client posts {euros: 30, lang: "fi"} to /api/lahjoita
    Then MobilePay is asked for a 3000-cent WEB_REDIRECT payment with scope "name"
    And the reference matches ^lahjoitus-fi-[0-9a-z]{20}$
    And the return URL is <origin>/fi/lahjoita/?maksu=<reference>
    And the response is 200 {redirectUrl} with an https URL
    And nothing is written to D1

  Scenario Outline: Amount outside the limits is refused
    When the client posts {euros: <euros>, lang: "fi"} to /api/lahjoita
    Then the response is 400 {error: "summa"} and MobilePay is not called

    Examples:
      | euros |
      | 9     |
      | 1001  |
      | 25.5  |
      | "30"  |

  Scenario: Unknown locale is refused
    When the client posts {euros: 30, lang: "de"} to /api/lahjoita
    Then the response is 400 {error: "lomake"}

  Scenario: Online mode off
    Given MOBILEPAY_WEBHOOK_SECRET is not set
    When the page asks GET /api/lahjoita
    Then the answer is {enabled: false}
    And the page shows MobilePay 46492, the bank transfer details and the party link, and no amounts

  Scenario: Donations have closed
    Given online mode is on and it is 2027-08-30 00:00 in Helsinki
    When the page asks GET /api/lahjoita
    Then the answer is {enabled: false}
    And POST /api/lahjoita answers 503 and GET /lahjoita?summa=50 goes to the page, without calling MobilePay

  Scenario: Payment confirmed after closing
    Given a payment lahjoitus-fi-… is AUTHORIZED and donations have closed
    When the webhook or the status check settles it
    Then it is captured, no row is written and the state is "paid"

  Scenario: MobilePay fails on start
    Given MobilePay answers 500 to the create call
    When the client posts {euros: 30, lang: "fi"} to /api/lahjoita
    Then the response is 503 {error: "palvelu"}
    And the page shows an error and the fallback

  Scenario: Return after a confirmed payment
    Given a payment lahjoitus-fi-… is AUTHORIZED for 5000 cents with payer name "Maija Meikäläinen"
    When the page asks GET /api/lahjoita?maksu=<reference>
    Then 5000 cents are captured
    And donations gets one row with cents 5000, lang "fi", payer_name "Maija Meikäläinen"
    And the answer is {state: "paid"} and the page shows the thanks state

  Scenario: Webhook settles a donation
    Given a signed AUTHORIZED webhook for reference lahjoitus-sv-…
    When POST /api/adoptoi/mobilepay handles it
    Then settleDonation runs and sign_adoptions is not touched

  Scenario: Webhook still settles an adoption
    Given a signed AUTHORIZED webhook for reference adoptoi-K-12345-…
    When POST /api/adoptoi/mobilepay handles it
    Then the adoption settle step runs and donations is not touched

  Scenario: Replay changes nothing
    Given a donation row for a reference already exists
    When the webhook or the status check settles it again
    Then no capture is made, the row count stays the same and the state is "paid"

  Scenario: Aborted payment
    Given the payment is ABORTED
    When the page asks GET /api/lahjoita?maksu=<reference>
    Then the answer is {state: "failed"} and no row is written

  Scenario: Malformed reference
    When the page asks GET /api/lahjoita?maksu=adoptoi-K-12345-x
    Then the answer is {state: "failed"} and MobilePay is not called

  Scenario: Owner lists donations with per-payer totals
    Given donations from "Maija Meikäläinen" of 1 000 € and 900 € and an approved sign adoption she paid of 120 €
    When the owner runs npm run donations:list
    Then her total reads 2 020 € and is flagged for disclosure

  Scenario: /mp is unchanged
    When a request GET /mp is handled
    Then the response is 302 to MobilePay box 46492
```

---

## Data Model

```sql
-- migrations/0008_donations.sql
CREATE TABLE donations (
    id INTEGER PRIMARY KEY,
    mp_reference TEXT NOT NULL UNIQUE,  -- lahjoitus-<lang>-<random>
    cents INTEGER NOT NULL,             -- captured amount
    lang TEXT NOT NULL,                 -- fi | sv | en, from the reference
    payer_name TEXT,                    -- from MobilePay profile scope "name"; null if not shared
    paid_at TEXT NOT NULL               -- ISO time of capture
);
```

```typescript
// src/lib/donations.ts
export const MIN_EUROS = 10
export const MAX_EUROS = 1000
export const PRESETS = [10, 30, 100] as const
export const DEFAULT_EUROS = 30
export const DONATE_PATH: Record<Lang, string> = { en: '/en/donate/', fi: '/fi/lahjoita/', sv: '/sv/donera/' }
export const isValidEuros = (value: unknown): value is number
export const parseSumma = (query: string | null): number | null
export const donationReference = (lang: Lang, random?: () => string): string
export const langOfReference = (reference: string): Lang | null
export const settleDonation: (db, config, fetchFn, reference, now) => Promise<'failed' | 'paid' | 'pending'>
export const handleDonationStart, handleDonationStatus
```

- Click count: a click is stored only for a person following a link (`isVisit`): a browser's user
  agent and `Sec-Fetch-Mode: navigate`. Everyone is redirected. Safari before 16.4 sends no such
  header, so its visits are not counted. The user agent is never stored. Rows from before the filter
  include visits by scripts.
- Click target: migration 0003's `target` gains the values `party` and `direct`. `form` keeps
  meaning a click on `/lahjoita` that lands on the donation page.
- Copy per locale in `src/content/donate.ts` (page text, button labels, states, `paymentDescription`).
- Retention: every `donations` row is deleted on 2027-08-30, the same date as the sign
  adoptions, by the 03:17 UTC run of `volunteer-purge.yml`; later runs repeat the deletion. The MobilePay portal keeps the association's own records.

---

## Dependencies

- [Sign adoption](../sign-adoption/spec.md) — ePayment client, `onlineConfig`, settle pattern,
  webhook registration, giver limits.
- [Campaign finance](../campaign-finance/spec.md) — `DonationMethods`, `donationUrl`, support
  association details.

---

## Anti-patterns

- **Starting a payment on GET without the bot check.** Link previews (WhatsApp, Meta, Slack) fetch
  every shared URL; only `/lahjoita?summa=N` starts a payment on GET, and only for a non-bot agent.
  The page's own `?summa` only selects.
- **Writing a row before the payment is confirmed.** Anyone can post to `/api/lahjoita`; rows on
  start would let spam fill D1. The reference carries the state instead.
- **Trusting the webhook body.** Always read the payment from the API before capturing.
- **A second webhook.** The registered webhook already receives every payment event of the sales
  unit; a second one would settle each payment twice. Dispatch by prefix.
- **Text above the pay button.** Every line there pushes the button towards the fold on small phones;
  put notes below it. `tests/e2e/donatePage.spec.ts` measures it.
- **Floats for money.** Euros are validated as integers and sent as integer cents.
- **Pointing `/lahjoita` back at the party form** anywhere on the site: party links use
  `/lahjoita/puolue`.
