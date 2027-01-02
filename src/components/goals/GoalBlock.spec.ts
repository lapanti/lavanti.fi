import { getByRole, queryByText } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { goalUnit } from '../../../tests/goalsFixtures'
import { renderAstroComponent } from '../../../tests/helpers'
import GoalBlock from './GoalBlock.astro'

describe('<GoalBlock />', () => {
    const goal = goalUnit('goal-a', 'one', 1)

    it('should render', async () => {
        const result = await renderAstroComponent(GoalBlock, {
            props: { fiscalHref: '/fi/tavoitteet/laskelma/', goal, lang: 'fi' },
        })

        expect(result.firstChild).toMatchSnapshot()
    })

    it('should set the key figure under the summary when the goal has one', async () => {
        const result = await renderAstroComponent(GoalBlock, {
            props: { goal: { ...goal, keyFigure: '800 €', keyFigureLabel: 'A month' }, lang: 'fi' },
        })
        const figure = result.querySelector('.goal-summary + .goal-figure')

        expect(figure).toHaveTextContent('800 €')
        expect(figure).toHaveTextContent('A month')
        expect(
            (await renderAstroComponent(GoalBlock, { props: { goal, lang: 'fi' } })).querySelector('.goal-figure')
        ).toBeNull()
    })

    it('should leave the title and the summary to the banner when headless', async () => {
        const result = await renderAstroComponent(GoalBlock, { props: { goal, headless: true, lang: 'fi', level: 1 } })

        expect(result.querySelector('h1')).toBeNull()
        expect(result.querySelector('.goal-summary')).toBeNull()
        expect(getByRole(result, 'heading', { level: 2, name: 'Miksi' })).toBeDefined()
        expect(result.querySelector('section.goal--headless')).toHaveAttribute('id', 'goal-a')
    })

    it('should put the anchor on the heading and keep the aliases as empty anchors', async () => {
        const result = await renderAstroComponent(GoalBlock, { props: { goal, lang: 'fi' } })
        const heading = getByRole(result, 'heading', { level: 2, name: goal.title })

        expect(heading).toHaveAttribute('id', 'goal-a')
        expect(result.querySelector('#goal-a-old')).toBeEmptyDOMElement()
        expect(result.querySelector('section.goal')).toHaveAttribute('aria-labelledby', 'goal-a')
    })

    it('should render the heading one level down on the full-text page', async () => {
        const result = await renderAstroComponent(GoalBlock, { props: { goal, lang: 'fi', level: 3 } })

        expect(getByRole(result, 'heading', { level: 3, name: goal.title })).toBeDefined()
        expect(getByRole(result, 'heading', { level: 4, name: 'Miksi' })).toBeDefined()
    })

    it('should render the heading as the h1 of the goal’s own page, with the anchor on the section', async () => {
        const result = await renderAstroComponent(GoalBlock, { props: { goal, lang: 'fi', level: 1 } })
        const heading = getByRole(result, 'heading', { level: 1, name: goal.title })

        expect(heading).not.toHaveAttribute('id')
        expect(result.querySelector('section.goal--page')).toHaveAttribute('id', 'goal-a')
        expect(result.querySelector('section.goal')).not.toHaveAttribute('aria-labelledby')
        expect(getByRole(result, 'heading', { level: 2, name: 'Miksi' })).toBeDefined()
    })

    it('should give every commitment and source its own id', async () => {
        const result = await renderAstroComponent(GoalBlock, { props: { goal, lang: 'fi' } })

        expect(result.querySelector('ol.goal-commitments li#goal-a-first')).toHaveTextContent(
            'I will do the first thing.'
        )
        expect(result.querySelector('ol.goal-commitments li#goal-a-second')).not.toBeNull()
        expect(result.querySelector('ol.goal-sources li#goal-a-source-1 a')).toHaveAttribute(
            'href',
            'https://example.com/report'
        )
    })

    it('should link the footnote marker to its source', async () => {
        const result = await renderAstroComponent(GoalBlock, { props: { goal, lang: 'fi' } })

        expect(getByRole(result, 'link', { name: 'Lähde 1' })).toHaveAttribute('href', '#goal-a-source-1')
    })

    it('should render the copy-link control as a plain link to the goal’s own page', async () => {
        const result = await renderAstroComponent(GoalBlock, { props: { goal, lang: 'fi' } })
        const link = getByRole(result, 'link', { name: `Kopioi linkki tavoitteeseen: ${goal.title}` })

        expect(link).toHaveAttribute('href', '/fi/tavoitteet/goal-a/')
        expect(link).toHaveAttribute('data-copied', 'Linkki kopioitu')
    })

    it('should link the price to the fiscal page only when there is one', async () => {
        const withFiscal = await renderAstroComponent(GoalBlock, {
            props: { fiscalHref: '/fi/tavoitteet/laskelma/', goal, lang: 'fi' },
        })
        const without = await renderAstroComponent(GoalBlock, { props: { goal, lang: 'fi' } })

        expect(getByRole(withFiscal, 'link', { name: 'Katso laskelma' })).toHaveAttribute(
            'href',
            '/fi/tavoitteet/laskelma/'
        )
        expect(queryByText(without, 'Katso laskelma')).toBeNull()
    })

    it('should leave out price, proof and sources a goal does not have', async () => {
        const result = await renderAstroComponent(GoalBlock, {
            props: { goal: { ...goal, price: undefined, proof: undefined, sources: [] }, lang: 'sv' },
        })

        expect(result.querySelector('.goal-price')).toBeNull()
        expect(result.querySelector('.goal-proof')).toBeNull()
        expect(result.querySelector('.goal-sources')).toBeNull()
        expect(result.querySelector('.goal-related')).toBeNull()
        expect(getByRole(result, 'heading', { name: 'Det här gör jag i riksdagen' })).toBeDefined()
    })

    it('should list the related blog posts between the track record and the sources', async () => {
        const related = [{ href: '/fi/blog/3/kolmas/', title: 'Kolmas' }]
        const result = await renderAstroComponent(GoalBlock, { props: { goal: { ...goal, related }, lang: 'fi' } })
        const list = result.querySelector('ul.goal-related')

        expect(getByRole(result, 'heading', { level: 3, name: 'Lue lisää' })).toBeDefined()
        expect(getByRole(result, 'link', { name: 'Kolmas' })).toHaveAttribute('href', '/fi/blog/3/kolmas/')
        expect(list?.querySelectorAll('li')).toHaveLength(1)
        expect(
            [...result.querySelectorAll('.goal-proof, .goal-related, .goal-sources')].map((each) => each.className)
        ).toEqual(['goal-fact goal-proof', 'goal-related', 'goal-sources'])
    })
})
