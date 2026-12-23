import { describe, expect, it } from 'vitest'

import { initialSelection, parseOwnAmount, pollDonation, returnedReference } from './donateClient'

const REFERENCE = 'lahjoitus-fi-abcdefghij0123456789'

describe('initialSelection', () => {
    it('selects 30 euros without a query', () => {
        expect(initialSelection('')).toEqual({ euros: 30, kind: 'preset' })
    })

    it('selects a preset from ?summa=', () => {
        expect(initialSelection('?summa=100')).toEqual({ euros: 100, kind: 'preset' })
    })

    it('fills the own amount for any other valid amount', () => {
        expect(initialSelection('?summa=50&utm_source=ig')).toEqual({ euros: 50, kind: 'own' })
    })

    it.each(['?summa=5000', '?summa=5', '?summa=abc', '?summa=50.5'])('ignores %s', (search) => {
        expect(initialSelection(search)).toEqual({ euros: 30, kind: 'preset' })
    })
})

describe('parseOwnAmount', () => {
    it('reads whole euros, with spaces allowed as thousands separators', () => {
        expect(parseOwnAmount('50')).toBe(50)
        expect(parseOwnAmount('1 000')).toBe(1000)
        expect(parseOwnAmount(' 10 ')).toBe(10)
    })

    it.each(['', '9', '1001', '25,5', '25.5', '-10', '1e2'])('refuses %j', (value) => {
        expect(parseOwnAmount(value)).toBeNull()
    })
})

describe('returnedReference', () => {
    it('reads a donation reference from ?maksu=', () => {
        expect(returnedReference(`?maksu=${REFERENCE}`)).toBe(REFERENCE)
    })

    it.each(['', '?maksu=adoptoi-K-12345-x', '?maksu=lahjoitus-fi-short'])('ignores %j', (search) => {
        expect(returnedReference(search)).toBeNull()
    })
})

describe('pollDonation', () => {
    const answers = (...states: (null | string)[]) => {
        let i = 0
        const urls: string[] = []
        const fetchFn = (async (url: string) => {
            urls.push(url)
            const state = states[Math.min(i++, states.length - 1)]

            return state === null ? new Response('', { status: 503 }) : Response.json({ state })
        }) as typeof fetch

        return { fetchFn, urls }
    }
    const noWait = async () => undefined

    it('stops at paid', async () => {
        const { fetchFn, urls } = answers('pending', 'paid')
        expect(await pollDonation(REFERENCE, fetchFn, 15, noWait)).toBe('paid')
        expect(urls).toEqual([`/api/lahjoita?maksu=${REFERENCE}`, `/api/lahjoita?maksu=${REFERENCE}`])
    })

    it('stops at failed', async () => {
        expect(await pollDonation(REFERENCE, answers('failed').fetchFn, 15, noWait)).toBe('failed')
    })

    it('answers pending when the tries run out or the check is down', async () => {
        expect(await pollDonation(REFERENCE, answers('pending').fetchFn, 3, noWait)).toBe('pending')
        expect(await pollDonation(REFERENCE, answers(null).fetchFn, 3, noWait)).toBe('pending')
    })

    it('fails a malformed reference without asking', async () => {
        const { fetchFn, urls } = answers('paid')
        expect(await pollDonation('../admin?x=1', fetchFn, 15, noWait)).toBe('failed')
        expect(urls).toHaveLength(0)
    })
})
