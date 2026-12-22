/*
 * GET /api/lahjoita (switched on? / ?maksu= payment state) and POST (start a MobilePay donation).
 * Logic and tests: src/lib/donations.ts.
 */
import { type DonationEnv, handleDonationStart, handleDonationStatus } from '../../src/lib/donations'

export const onRequestGet = ({ env, request }: { env: DonationEnv; request: Request }) =>
    handleDonationStatus(request, env, fetch)

export const onRequestPost = ({ env, request }: { env: DonationEnv; request: Request }) =>
    handleDonationStart(request, env, fetch)
