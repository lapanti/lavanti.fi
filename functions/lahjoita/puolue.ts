/*
 * GET /lahjoita/puolue — counts the click, then 302 to the party's card and bank donation form.
 * Logic and tests: src/lib/volunteers.ts.
 */
import { handlePartyDonate, type VolunteerEnv } from '../../src/lib/volunteers'

export const onRequestGet = ({ env, request }: { env: VolunteerEnv; request: Request }) =>
    handlePartyDonate(request, env)
