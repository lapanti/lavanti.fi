import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

const MAIN_PAGES = {
    en: read('./en/about/index.mdx'),
    fi: read('./fi/laurista/index.mdx'),
    sv: read('./sv/om-lauri/index.mdx'),
}
const fiCv = read('../content/fi-cv.ts')

const frontmatterValue = (source: string, key: string) =>
    new RegExp(`^${key}: (['"])(.*)\\1$`, 'm').exec(source)?.[2] ?? ''

/** Hero intro plus body text: no frontmatter, imports, tags, attributes or newsletter plate. */
const readerText = (source: string) => {
    const body = source
        .slice(source.indexOf('\n---\n', 4) + 5)
        .replace(/^import .*$/gm, '')
        .replace(/<NewsletterPlate>[\s\S]*<\/NewsletterPlate>/, '')
        .replace(/items=\{socialChips\}/g, '')
        .replace(/\{ href: '[^']*', label: ('[^']*'|"[^"]*") \}/g, '$1')
        .replace(/<[A-Za-z/][^>]*?>/g, ' ')
        .replace(/[{}[\]]|items=|\/>/g, ' ')

    return `${frontmatterValue(source, 'intro')} ${body}`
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
        expect(source.match(/<PhotoStrip [^>]*layout="grid"/g)).toHaveLength(2)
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
