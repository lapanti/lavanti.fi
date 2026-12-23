/*
 * GET / — server-side language redirect (#1666). Swedish browsers go to /sv/, everyone else to
 * the Finnish default. 302, not 301: the target depends on the request, so neither browsers nor
 * crawlers may pin one answer. `Vary: Accept-Language` keeps shared caches from doing the same.
 *
 * Kept free of imports so scripts/checks/dist-crawl.ts can load it under --experimental-strip-types.
 */

/** Every path `/` can answer with; dist-crawl checks each is a built page and not a redirect source. */
export const ROOT_TARGETS = ['/fi/', '/sv/'] as const

type RootTarget = (typeof ROOT_TARGETS)[number]

// RFC 9110: a basic language range or wildcard, optionally weighted from 0 to 1 with up to three decimals.
const PREFERENCE = /^([a-z]{1,8}(?:-[a-z0-9]{1,8})*|\*)(?:[ \t]*;[ \t]*q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?$/i

/**
 * Pick the highest-weighted acceptable language, ignoring malformed entries and q=0.
 * Ties keep header order. Only a winning `sv` primary subtag overrides the Finnish default.
 */
export const rootTarget = (acceptLanguage: string | null): RootTarget => {
    let best = { lang: 'fi', q: 0 }
    for (const part of (acceptLanguage ?? '').split(',')) {
        const match = PREFERENCE.exec(part.trim())
        if (!match) continue
        const [, tag, weight] = match
        const q = Number(weight ?? 1)
        if (q <= best.q) continue
        best = { lang: tag.toLowerCase().split('-')[0], q }
    }

    return best.lang === 'sv' ? '/sv/' : '/fi/'
}

/** One-hop redirect from `/` to the language root, query string preserved. */
export const handleRoot = (request: Request): Response => {
    const url = new URL(request.url)
    const location = `${rootTarget(request.headers.get('Accept-Language'))}${url.search}`

    return new Response(null, {
        headers: {
            'Cache-Control': 'private, max-age=0',
            Location: location,
            Vary: 'Accept-Language',
        },
        status: 302,
    })
}
