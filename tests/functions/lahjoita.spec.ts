/*
 * The Pages Function entry points only wire requests to src/lib; this checks the wiring.
 * The behaviour itself is tested in src/lib/donations.spec.ts and src/lib/volunteers.spec.ts.
 */
import { describe, expect, it } from 'vitest'

import { onRequestGet as status, onRequestPost as start } from '../../functions/api/lahjoita'
import { onRequestGet as list } from '../../functions/api/lahjoita/lista'
import { onRequestGet as link } from '../../functions/lahjoita/index'
import { onRequestGet as party } from '../../functions/lahjoita/puolue'

// No DB and no MobilePay keys: online donations are off and nothing is counted.
const env = {}

describe('donation functions', () => {
    it('GET /lahjoita opens the donation page', async () => {
        const res = await link({ env, request: new Request('https://lavanti.fi/lahjoita?summa=50') })
        expect(res.status).toBe(302)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/fi/lahjoita/?summa=50')
    })

    it('GET /lahjoita/puolue goes to the party form', async () => {
        const res = await party({ env, request: new Request('https://lavanti.fi/lahjoita/puolue') })
        expect(res.status).toBe(302)
        expect(res.headers.get('Location')).toMatch(/^https:\/\/[^/]*vihreat\.fi\//)
    })

    it('GET /api/lahjoita reports online donations off', async () => {
        const res = await status({ env, request: new Request('https://lavanti.fi/api/lahjoita') })
        expect(await res.json()).toEqual({ enabled: false })
    })

    it('POST /api/lahjoita refuses while online donations are off', async () => {
        const request = new Request('https://lavanti.fi/api/lahjoita', {
            body: JSON.stringify({ euros: 30, lang: 'fi' }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
        })
        const res = await start({ env, request })
        expect(res.ok).toBe(false)
    })

    it('GET /api/lahjoita/lista needs the owner token', async () => {
        const res = await list({ env, request: new Request('https://lavanti.fi/api/lahjoita/lista') })
        expect(res.status).toBe(401)
    })
})
