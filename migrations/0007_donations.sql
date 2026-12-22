-- MobilePay online donations from /lahjoita (spec: .agents/specs/donate/spec.md).
-- Apply after 0006: npx wrangler d1 execute lavanti-fi --remote --file=migrations/0007_donations.sql
--
-- One row per captured payment; nothing is stored when a payment starts.
-- mp_reference: lahjoitus-<lang>-<random>, unique so a replayed webhook or status check adds nothing.
-- payer_name: the name MobilePay shared (profile scope "name"), for the giver limits.
-- Every row is deleted after 2027-08-30 by volunteer-purge.yml.

CREATE TABLE donations (
    id INTEGER PRIMARY KEY,
    mp_reference TEXT NOT NULL UNIQUE,
    cents INTEGER NOT NULL,
    lang TEXT NOT NULL,
    payer_name TEXT,
    paid_at TEXT NOT NULL
);
