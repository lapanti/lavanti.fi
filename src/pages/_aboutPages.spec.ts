import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { socialChips } from '../content/social'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

const MAIN_PAGES = {
    en: read('./en/about/index.mdx'),
    fi: read('./fi/laurista/index.mdx'),
    sv: read('./sv/om-lauri/index.mdx'),
}
const fiCv = read('../content/fi-cv.ts')

const frontmatterValue = (source: string, key: string) =>
    new RegExp(`^${key}: (['"])(.*)\\1$`, 'm').exec(source)?.[2] ?? ''

/** A quoted JS or JSX string, either quote style; group 2 is its content. */
const QUOTED = /(['"])((?:(?!\1).)*)\1/g

/**
 * Hero intro plus everything the body shows a reader: prose, plate eyebrows and headings, the
 * facts list and the chip labels. Photo captions and the newsletter plate are outside the budget.
 */
const readerText = (source: string) => {
    const body = source
        .slice(source.indexOf('\n---\n', 4) + 5)
        .replace(/^import .*$/gm, '')
        .replace(/<NewsletterPlate>[\s\S]*<\/NewsletterPlate>/, '')
    const attributes = [...body.matchAll(/\b(?:eyebrow|heading)="([^"]*)"/g)].map(([, text]) => text)
    const facts = [...body.matchAll(/<FactsList[\s\S]*?\/>/g)].flatMap(([list]) =>
        [...list.matchAll(QUOTED)].map(([, , text]) => text)
    )
    const chipLabels = [...body.matchAll(/label: (['"])((?:(?!\1).)*)\1/g)].map(([, , text]) => text)
    const prose = body.replace(/<[A-Za-z/][^>]*?>/g, ' ')

    return [
        frontmatterValue(source, 'intro'),
        ...attributes,
        ...facts,
        ...chipLabels,
        ...socialChips.map(({ label }) => label),
        prose,
    ].join(' ')
}

const words = (text: string) => text.split(/\s+/).filter((word) => /\p{L}|\d/u.test(word)).length

describe('about pages', () => {
    it.each(Object.entries(MAIN_PAGES))('%s stays within the 650-word budget', (_lang, source) => {
        expect(words(readerText(source))).toBeLessThanOrEqual(650)
    })

    it.each(Object.entries(MAIN_PAGES))('%s has the Lauri Lavanti hero and no CV or game shelf', (_lang, source) => {
        expect(frontmatterValue(source, 'title')).toBe('Lauri')
        expect(frontmatterValue(source, 'emphasis')).toBe('Lavanti')
        expect(frontmatterValue(source, 'pageTitle')).toMatch(/^Lauri Lavanti/)
        expect(frontmatterValue(source, 'pageTitle')).not.toMatch(/teknologiaosaaja/i)
        expect(frontmatterValue(source, 'description').length).toBeLessThanOrEqual(155)
        expect(words(frontmatterValue(source, 'intro'))).toBeLessThanOrEqual(40)
        expect(source).not.toMatch(/CurriculumVitae|GameShelf|personDescription/)
        expect(source.match(/<PhotoStrip [^>]*dense layout="grid"/g)).toHaveLength(2)
        expect(source.match(/variant="buttons"/g)).toHaveLength(1)
        expect(source).toMatch(/ctaHref: '#(mukaan|med|join)'/)
        expect(source.match(/ground="(aqua|peach)"/g)).toEqual(['ground="aqua"', 'ground="peach"'])
        expect(source.match(/<PhotoStrip /g)).toHaveLength(2)
    })

    it('writes the Finnish page in the first person', () => {
        const text = readerText(MAIN_PAGES.fi)
        for (const thirdPerson of ['Lauri Lavanti on', 'Hän on', 'Hänen', 'Lauri kertoi']) {
            expect(text).not.toContain(thirdPerson)
        }
    })

    it('anchors the JSON-LD Person id on the Finnish page', () => {
        expect(MAIN_PAGES.fi.match(/ id="person"/g)).toHaveLength(1)
    })

    it('keeps the retired wording out of the Finnish page', () => {
        const text = readerText(MAIN_PAGES.fi)
        for (const banned of [/sidosryhm/i, /sillanrakentaj/i, /\bei ole [^.]{0,60}, vaan\b/i, /\bei pohjaa\b/i]) {
            expect(text).not.toMatch(banned)
        }
    })

    it('keeps the retired wording and English job titles out of the Finnish CV', () => {
        for (const banned of [
            /kandidaatte/i,
            /vakiinnuttaen/i,
            /saaden/i,
            /tavaten/i,
            /tasapainottaen/i,
            /observability/i,
        ]) {
            expect(fiCv).not.toMatch(banned)
        }
        const titles = [...fiCv.matchAll(/^\s*title: '(.*)',$/gm)].map(([, title]) => title)
        expect(titles.length).toBeGreaterThan(0)
        for (const title of titles) expect(title).not.toMatch(/developer|engineer|lead|trainee/i)
    })
})
