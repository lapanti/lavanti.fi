import { describe, expect, it } from 'vitest'

import { collections } from './content.config'

const entry = {
    description: 'Description',
    id: 1,
    lang: 'fi',
    pageTitle: 'Page title',
    slug: 'slug',
    title: 'Title',
}
const fixtures = {
    newsletters: { ...entry, publishDate: '2028-04-11', sent: '2028-02-29', updatedDate: '2028-04-11' },
    posts: {
        ...entry,
        alt: 'Alt',
        heroImage: 'hero',
        publishDate: '2028-02-29',
        tags: ['tag'],
        updatedDate: '2028-02-29',
    },
}

const parse = (name: keyof typeof collections, dates: Record<string, string> = {}) => {
    const { schema } = collections[name]
    if (!schema || typeof schema === 'function') throw new Error(`Expected a static schema for ${name}`)

    return schema.safeParse({ ...fixtures[name], ...dates })
}

describe.each(['posts', 'newsletters'] as const)('%s collection', (name) => {
    it('preserves valid leap-year dates', () => {
        expect(parse(name).data).toEqual(fixtures[name])
    })

    it.each(['publishDate', 'updatedDate'])('rejects an impossible %s', (field) => {
        expect(parse(name, { [field]: '2026-02-31' }).error?.issues).toMatchObject([
            { message: expect.stringContaining('YYYY-MM-DD'), path: [field] },
        ])
    })
})

describe('newsletter embargo', () => {
    it.each(['2026-02-31', '2026-02-29', 'not-a-date'])('reports only sent for an invalid send date %s', (sent) => {
        // April 14 would satisfy the embargo if February 31 rolled over to March 3.
        const result = parse('newsletters', { publishDate: '2026-04-14', sent })

        expect(result.error?.issues).toMatchObject([{ path: ['sent'] }])
    })

    it.each(['2028-04-10', '2028-04-12'])('rejects %s, one day before or after the embargo lifts', (publishDate) => {
        expect(parse('newsletters', { publishDate }).error?.issues).toMatchObject([
            { message: expect.stringContaining('expected 2028-04-11'), path: ['publishDate'] },
        ])
    })
})
