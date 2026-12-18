import { describe, expect, it } from 'vitest'

import {
    type Adoption,
    adoptionSlug,
    capCheck,
    composeArgument,
    confirmationMail,
    donation,
    formatPages,
    looksLikeCompany,
    mailFields,
    needsPayer,
    pageEntry,
    payerKey,
    payerTotals,
    printCsv,
    printRound,
    resolveIds,
    sameName,
    signLabel,
} from './entry'

const row = (patch: Partial<Adoption> = {}): Adoption => ({
    approved_at: null,
    billing_address: null,
    business_id: null,
    company_name: null,
    consent_page_at: null,
    created_at: '2026-11-14T10:00:00Z',
    email: 'sjoerd@example.fi',
    id: 1,
    lang: 'fi',
    message: null,
    message_approved_at: null,
    municipality: 'kirkkonummi',
    named: 1,
    paid_at: null,
    paid_via: null,
    payer_name: null,
    printed_at: null,
    public: 0,
    quantity: 1,
    ref_code: 'K-12345',
    sign_name: 'Sjoerd',
    status: 'pending',
    ...patch,
})

/** A donation without a name on the sign. */
const unnamed = (patch: Partial<Adoption> = {}) => row({ named: 0, sign_name: null, ...patch })

describe('donations without a name', () => {
    it('marks them in the list and asks for the payer only when nothing else names the giver', () => {
        expect(signLabel(unnamed())).toBe('[EI NIMEÄ KYLTTIIN]')
        expect(signLabel(row())).toBe('Sjoerd')
        expect(needsPayer(unnamed())).toBe(true)
        expect(needsPayer(unnamed({ payer_name: 'Matti' }))).toBe(false)
        expect(needsPayer(unnamed({ company_name: 'Paja Oy' }))).toBe(false)
        expect(needsPayer(row())).toBe(false)
        expect(payerKey(unnamed({ payer_name: 'Matti' }))).toBe('matti')
    })

    it('leaves them out of the print list but counts their signs', () => {
        const round = printRound([row({ quantity: 2 }), unnamed({ id: 2, quantity: 3 }), unnamed({ id: 3 })])
        expect(round.named.map((r) => r.id)).toEqual([1])
        expect(round.unnamed.map((r) => r.id)).toEqual([2, 3])
        expect(round.unnamedSigns).toBe(4)
    })

    it('writes a confirmation without the name or the revocation line', () => {
        const body = confirmationMail(unnamed({ quantity: 2 }))
        expect(body).toContain('Kiitos, että tuet kylttejä')
        expect(body).toContain('nimesi ei tule kyltteihin')
        expect(body).not.toContain('perua luvan')
        expect(confirmationMail(unnamed({ lang: 'sv' }))).toContain('inte på skylten')
        expect(confirmationMail(unnamed({ lang: 'en' }))).toContain('will not go on the sign')
    })
})

describe('looksLikeCompany', () => {
    it.each(['Paja Oy', 'Paja Oyj', 'Kahvila Ab', 'Tmi Virtanen', 'Lohjan Sport ry', 'Rakennus Ky.', 'Osuuskunta Osk'])(
        'flags %s',
        (name) => expect(looksLikeCompany(name)).toBe(true)
    )

    it.each(['Sjoerd', 'Abraham Oyelaran', 'Ryan', 'Kyösti'])('lets %s through', (name) => {
        expect(looksLikeCompany(name)).toBe(false)
    })
})

describe('payer totals and caps', () => {
    it('keys the giver by company, then payer, then sign name', () => {
        expect(payerKey(row({ company_name: 'Paja Oy', payer_name: 'Matti' }))).toBe('paja oy')
        expect(payerKey(row({ payer_name: ' Matti  Meikäläinen ' }))).toBe('matti meikäläinen')
        expect(payerKey(row())).toBe('sjoerd')
    })

    it('compares names without case or spacing', () => {
        expect(sameName(' sjoerd ', 'Sjoerd')).toBe(true)
        expect(sameName('Matti', 'Sjoerd')).toBe(false)
    })

    it('sums approved donations per giver', () => {
        const totals = payerTotals([row({ quantity: 2 }), row({ quantity: 3 }), row({ sign_name: 'Anna' })])
        expect(totals.get('sjoerd')).toBe(135)
        expect(totals.get('anna')).toBe(30)
        expect(donation(row({ quantity: 10 }))).toBe(190)
        expect(() => donation(row({ quantity: 4 }))).toThrow(RangeError)
    })

    it('warns from 2 000 euros and stops above 6 000', () => {
        expect(capCheck(1990)).toBe('ok')
        expect(capCheck(2000)).toBe('warn')
        expect(capCheck(6000)).toBe('warn')
        expect(capCheck(6030)).toBe('stop')
    })
})

describe('resolveIds', () => {
    it('accepts ids and refs and reports the rest', () => {
        const rows = [row(), row({ id: 2, ref_code: 'K-22222' })]
        expect(resolveIds(['1', 'K-22222', '9', 'K-00000'], rows)).toEqual({ ids: [1, 2], unknown: ['9', 'K-00000'] })
    })
})

describe('adoptionSlug', () => {
    it('strips diacritics and punctuation', () => {
        expect(adoptionSlug('Åsa Ødegaard', [])).toBe('asa-odegaard')
        expect(adoptionSlug("Anna-Liisa O'Brien Jr.", [])).toBe('anna-liisa-o-brien-jr')
    })

    it('avoids taken and reserved slugs', () => {
        expect(adoptionSlug('Sjoerd', ['sjoerd', 'sjoerd-2'])).toBe('sjoerd-3')
        expect(adoptionSlug('Kiitos', [])).toBe('kiitos-2')
        expect(adoptionSlug('Lahjoita', [])).toBe('lahjoita-2')
        expect(adoptionSlug('…', [])).toBe('kummi')
    })
})

describe('pageEntry', () => {
    it('carries only an approved message', () => {
        const named = (patch: Partial<Adoption>) => ({ ...row(patch), sign_name: 'Sjoerd' })
        expect(pageEntry(named({ message: 'Hei' }), [])).toEqual({ lang: 'fi', name: 'Sjoerd', slug: 'sjoerd' })
        expect(pageEntry(named({ message: 'Hei', message_approved_at: '2026-11-14' }), [])).toEqual({
            lang: 'fi',
            message: 'Hei',
            name: 'Sjoerd',
            slug: 'sjoerd',
        })
        expect(formatPages([])).toBe('[]\n')
    })
})

describe('confirmationMail', () => {
    it('prints the recipient, subject and body in the adopter language, ready to copy', () => {
        const mail = confirmationMail(row({ lang: 'sv', quantity: 2 }))
        const lines = mail.split('\n')
        expect(lines[0]).toBe('To:      sjoerd@example.fi')
        expect(lines[1]).toMatch(/^Subject: \S/)
        expect(mail).toContain('Grattis till dina nya adoptivskyltar')
        expect(mail).toContain('K-12345')
        expect(mail).not.toContain('mailto:')
        expect(mail).not.toMatch(/%[0-9A-F]{2}/)
    })
})

describe('composeArgument', () => {
    it('puts the body inline, so Thunderbird adds its own signature', () => {
        const { body, subject, to } = mailFields(row())
        expect(subject).toBe('Onnea uudesta adoptiokyltistäsi')
        expect(body.trimEnd().endsWith('Lämpimin terveisin')).toBe(true)
        expect(composeArgument(to, subject, 'Hei,\nkiitos')).toBe(
            "to='sjoerd@example.fi',subject='Onnea uudesta adoptiokyltistäsi',body='Hei,\nkiitos'"
        )
    })

    it('gives up on a single quote, which would end the quoted value', () => {
        expect(composeArgument("o'brien@example.fi", 'S', 'B')).toBeNull()
        expect(composeArgument('a@example.fi', 'S', 'nimesi "O\'Brien"')).toBeNull()
    })
})

describe('printCsv', () => {
    it('quotes cells that need it', () => {
        const csv = printCsv([row({ company_name: 'Paja "Oy", Ab', sign_name: 'Paja Oy' })])
        expect(csv).toBe(
            'id,ref_code,sign_name,quantity,municipality,company_name\n1,K-12345,Paja Oy,1,kirkkonummi,"Paja ""Oy"", Ab"\n'
        )
    })
})
