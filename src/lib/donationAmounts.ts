/**
 * Donation amounts and page paths (spec: .agents/specs/donate/spec.md), shared by the server
 * (donations.ts) and the page script (donateClient.ts). No imports beyond types, so the browser
 * bundle stays small.
 */
import type { Lang } from '../content/nav'

export const MIN_EUROS = 10
export const MAX_EUROS = 1000
export const PRESETS = [10, 30, 100] as const
export const DEFAULT_EUROS = 30

export const DONATE_PATH: Record<Lang, string> = { en: '/en/donate/', fi: '/fi/lahjoita/', sv: '/sv/donera/' }

/** A whole number of euros from MIN_EUROS to MAX_EUROS; a string or a fraction is not one. */
export const isValidEuros = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= MIN_EUROS && value <= MAX_EUROS

/** `?summa=` as whole euros in range, or null. Only plain digits count: "50", never "5e1" or "50.0". */
export const parseSumma = (query: null | string): null | number => {
    if (query === null || !/^\d{1,4}$/.test(query)) return null
    const euros = Number(query)

    return isValidEuros(euros) ? euros : null
}
