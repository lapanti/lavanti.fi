/*
 * GET /lahjoita — the donation page, or with `?summa=N` straight to MobilePay; counts the click.
 * Logic and tests: src/lib/donations.ts.
 */
import { type DonationEnv, handleDonateLink } from '../../src/lib/donations'

export const onRequestGet = ({ env, request }: { env: DonationEnv; request: Request }) =>
    handleDonateLink(request, env, fetch)
