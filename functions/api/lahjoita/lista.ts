// GET /api/lahjoita/lista — confirmed donations for the owner CLI. Logic and tests: src/lib/donations.ts.
import { type DonationEnv, handleDonationList } from '../../../src/lib/donations'

export const onRequestGet = ({ env, request }: { env: DonationEnv & { ADOPTIONS_TOKEN?: string }; request: Request }) =>
    handleDonationList(request, env)
