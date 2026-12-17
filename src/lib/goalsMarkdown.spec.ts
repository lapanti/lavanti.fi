import { describe, expect, it } from 'vitest'

import { goalsUnits, groupedUnits } from '../../tests/goalsFixtures'
import { buildGoalsSites } from './goals'
import { goalMarkdown, goalsFileMarkdown, shiftMarkdownHeadings, themeFileMarkdown } from './goalsMarkdown'

const ORIGIN = 'https://lavanti.fi/'
const sites = buildGoalsSites(goalsUnits())

describe('shiftMarkdownHeadings', () => {
    it('moves ATX headings down and leaves other lines alone', () => {
        expect(shiftMarkdownHeadings('## A\n\nText #2\n\n###### B', 1)).toBe('### A\n\nText #2\n\n###### B')
    })
})

describe('goalMarkdown', () => {
    const markdown = goalMarkdown(sites.fi.themes[0].goals[0], 3, 'https://lavanti.fi/fi/tavoitteet/yksi/', sites.fi)

    it('opens with the heading and the address of the goal’s anchor', () => {
        expect(markdown.startsWith('### Title of goal-a\n\n<https://lavanti.fi/fi/tavoitteet/yksi/#goal-a>')).toBe(true)
    })

    it('scopes footnotes to the goal and defines them from the sources', () => {
        expect(markdown).toContain('**Miksi.** Because of 42 percent.[^goal-a-1]')
        expect(markdown).toContain('[^goal-a-1]: Statistics Office, A report, 2026. https://example.com/report')
    })

    it('numbers the commitments and labels price and proof', () => {
        expect(markdown).toContain(
            '**Mitä teen eduskunnassa**\n\n1. I will do the first thing.\n2. I will do the second thing.'
        )
        expect(markdown).toContain(
            '**Hinta:** About 10 million euros a year. (https://lavanti.fi/fi/tavoitteet/laskelma/)'
        )
        expect(markdown).toContain('**Näyttö:** I have already proposed this.')
    })

    it('leaves out the fiscal link, price and proof a goal or language does not have', () => {
        const sv = goalMarkdown(sites.sv.themes[0].goals[0], 2, 'https://lavanti.fi/sv/mal/ett/', sites.sv)
        const bare = goalMarkdown(
            { ...sites.fi.themes[0].goals[0], price: undefined, proof: undefined, sources: [] },
            2,
            ORIGIN,
            sites.fi
        )

        expect(sv).toContain('**Pris:** About 10 million euros a year.\n')
        expect(bare).not.toContain('**Hinta')
        expect(bare).not.toContain('**Näyttö')
        expect(bare).not.toContain('[^goal-a-1]:')
        expect(bare).not.toContain('**Lue lisää')
    })

    it('lists the related posts with absolute addresses ahead of the sources', () => {
        const related = goalMarkdown(
            { ...sites.fi.themes[0].goals[0], related: [{ href: '/fi/blog/3/kolmas/', title: 'Kolmas' }] },
            2,
            'https://lavanti.fi/fi/tavoitteet/yksi/',
            sites.fi
        )

        expect(related).toContain('**Lue lisää**\n\n- [Kolmas](https://lavanti.fi/fi/blog/3/kolmas/)\n\n[^goal-a-1]:')
    })
})

describe('themeFileMarkdown', () => {
    const markdown = themeFileMarkdown(sites.fi.themes[0], ORIGIN, sites.fi)

    it('renders the theme as a document of its own', () => {
        expect(
            markdown.startsWith(
                '# Pilari yksi: Title of one\n\n*Digitaalisesti itsenäinen Suomi tarvitsee tämän pilarin.*'
            )
        ).toBe(true)
        expect(markdown).toContain('## What does this theme change?\n\nThe direct answer.')
        expect(markdown).toContain('## Title of goal-a')
        expect(markdown.indexOf('## Title of goal-a')).toBeLessThan(markdown.indexOf('## Title of goal-b'))
        expect(markdown.endsWith('## Lisäksi\n\n- A minor measure.\n')).toBe(true)
    })

    it('puts a grouped theme’s goals under a heading per group, one level further down', () => {
        const site = buildGoalsSites(groupedUnits()).fi
        const grouped = themeFileMarkdown(site.themes[0], ORIGIN, site)
        const order = [
            '## Group A',
            '### Title of goal-y',
            '### Title of goal-z',
            '## Group B',
            '### Title of goal-x',
        ].map((line) => grouped.indexOf(`\n${line}\n`))

        expect(grouped.startsWith('# Pilari kaksi: Title of grouped\n')).toBe(true)
        expect(order.every((index) => index > 0)).toBe(true)
        expect(order).toEqual(order.toSorted((a, b) => a - b))
    })

    it('opens the goal theme with its slogan line', () => {
        expect(themeFileMarkdown(sites.fi.themes[1], ORIGIN, sites.fi)).toContain(
            '# Määränpää: Title of two\n\n*Omilla ehdoillamme tarkoittaa, että päätämme itse.*'
        )
    })

    it('leaves out the also list when the theme has none', () => {
        const theme = { ...sites.fi.themes[0], theme: { ...sites.fi.themes[0].theme, also: [] } }

        expect(themeFileMarkdown(theme, ORIGIN, sites.fi)).not.toContain('Lisäksi')
    })
})

describe('goalsFileMarkdown', () => {
    const markdown = goalsFileMarkdown(sites.fi, ORIGIN)!

    it('is built only for a complete language', () => {
        expect(goalsFileMarkdown(sites.sv, ORIGIN)).toBeUndefined()
    })

    it('opens with the title, the slogan, the lede, where the text lives and the short story', () => {
        expect(
            markdown.startsWith(
                '# Title of the-hub: Teknologiaa omilla ehdoillamme\n\n> The campaign story.\n\n<https://lavanti.fi/fi/tavoitteet/> · Päivitetty 10.12.2026\n\nThe story in two sentences.\n'
            )
        ).toBe(true)
    })

    it('scopes the footnotes of a page unit and defines them from its sources', () => {
        const units = goalsUnits().map((unit) =>
            unit.kind === 'fiscal'
                ? {
                      ...unit,
                      body: 'A sum.[^1]',
                      sources: [
                          {
                              date: '',
                              n: 1,
                              publisher: 'Ministry',
                              title: 'A survey',
                              url: 'https://example.com/survey',
                          },
                      ],
                  }
                : unit
        )
        const withSources = goalsFileMarkdown(buildGoalsSites(units).fi, ORIGIN)

        expect(withSources).toContain('A sum.[^the-fiscal-1]')
        expect(withSources).toContain('[^the-fiscal-1]: Ministry, A survey. https://example.com/survey')
    })

    it('follows the order of the full-text page and nests the headings', () => {
        const order = [
            '## Title of the-story',
            '### Section',
            '## Pilari yksi: Title of one',
            '### Title of goal-a',
            '## Määränpää: Title of two',
            '## Title of the-fiscal',
            '## Title of the-closing',
        ].map((line) => markdown.indexOf(`\n${line}\n`))

        expect(order.every((index) => index > 0)).toBe(true)
        expect(order).toEqual(order.toSorted((a, b) => a - b))
    })
})
