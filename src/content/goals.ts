import type { Lang } from './nav'

/**
 * Template strings of the goals pages (.agents/specs/goals/spec.md). The text of the
 * goals themselves lives in the `goals` collection, src/content/goals/<unit>/. The
 * section's own name is `breadcrumbLabels.goals` in src/lib/breadcrumbs.ts.
 */

/** A theme's place in the campaign story: what the rest stands on, one of its pillars, or what they carry. */
export type GoalsTier = 'foundation' | 'goal' | 'pillar'
export type GoalsPillar = 1 | 2 | 3

interface GoalsLabels {
    /** "Mitä teen eduskunnassa": the numbered commitments. */
    commitments: string
    /** Announced to screen readers after the copy-link control copied the address. */
    copied: string
    /** Accessible name of the copy-link control beside a goal heading. */
    copyLink: (title: string) => string
    downloadMarkdown: string
    downloadPdf: string
    downloads: string
    /** Link from a goal's price line and from the hub to the fiscal page. */
    fiscalLink: string
    /** Link to the full-text page. */
    fullText: string
    /** Title suffix of the full-text page: "<hub title>: koko teksti". */
    fullTextTitle: string
    /** Heading of the goals list in the home page's block of the goal theme. */
    goalThemeGoals: string
    /** Heading of the goals list in a pillar block of the home and election pages; Finnish names the pillar. */
    pillarGoals: (pillar: GoalsPillar) => string
    /** "Hinta" */
    price: string
    /** "Näyttö": what the candidate has already done. */
    proof: string
    /** "Lue lisää": the blog posts a goal names as further reading. */
    related: string
    /** Heading of the other goals of the same theme on a goal page. */
    sameTheme: string
    /** Accessible name of a footnote link: "Lähde 2". */
    source: string
    /** "Lähteet" */
    sources: string
    /** Accessible name of a wide table's scroll container. */
    table: string
    updated: string
    /** "Miksi" */
    why: string
}

/** The Finnish pillar lists are headed by the pillar's subject: economy, education, freedom. */
const PILLAR_GOALS_FI: Record<GoalsPillar, string> = {
    1: 'Tavoitteeni taloudelle',
    2: 'Tavoitteeni sivistykselle',
    3: 'Tavoitteeni vapaudelle',
}

export const goalsLabels: Record<Lang, GoalsLabels> = {
    en: {
        commitments: 'What I will do in Parliament',
        copied: 'Link copied',
        copyLink: (title) => `Copy link to the goal: ${title}`,
        downloadMarkdown: 'Markdown (.md)',
        downloadPdf: 'PDF',
        downloads: 'Download all goals',
        fiscalLink: 'See the costing',
        fullText: 'Read all goals on one page',
        fullTextTitle: 'full text',
        goalThemeGoals: 'My goals in this theme',
        pillarGoals: () => 'My goals in this pillar',
        price: 'Cost',
        proof: 'Track record',
        related: 'Read more',
        sameTheme: 'Other goals in this theme',
        source: 'Source',
        sources: 'Sources',
        table: 'Table',
        updated: 'Updated',
        why: 'Why',
    },
    fi: {
        commitments: 'Mitä teen eduskunnassa',
        copied: 'Linkki kopioitu',
        copyLink: (title) => `Kopioi linkki tavoitteeseen: ${title}`,
        downloadMarkdown: 'Markdown (.md)',
        downloadPdf: 'PDF',
        downloads: 'Lataa kaikki tavoitteet',
        fiscalLink: 'Katso laskelma',
        fullText: 'Lue kaikki tavoitteet yhdeltä sivulta',
        fullTextTitle: 'koko teksti',
        goalThemeGoals: 'Tavoitteeni tässä teemassa',
        pillarGoals: (pillar) => PILLAR_GOALS_FI[pillar],
        price: 'Hinta',
        proof: 'Näyttö',
        related: 'Lue lisää',
        sameTheme: 'Muut tämän teeman tavoitteet',
        source: 'Lähde',
        sources: 'Lähteet',
        table: 'Taulukko',
        updated: 'Päivitetty',
        why: 'Miksi',
    },
    sv: {
        commitments: 'Det här gör jag i riksdagen',
        copied: 'Länken kopierad',
        copyLink: (title) => `Kopiera länk till målet: ${title}`,
        downloadMarkdown: 'Markdown (.md)',
        downloadPdf: 'PDF',
        downloads: 'Ladda ner alla mål',
        fiscalLink: 'Se kalkylen',
        fullText: 'Läs alla mål på en sida',
        fullTextTitle: 'hela texten',
        goalThemeGoals: 'Mina mål i det här temat',
        pillarGoals: () => 'Mina mål i den här pelaren',
        price: 'Pris',
        proof: 'Det här har jag gjort',
        related: 'Läs mer',
        sameTheme: 'Andra mål i det här temat',
        source: 'Källa',
        sources: 'Källor',
        table: 'Tabell',
        updated: 'Uppdaterad',
        why: 'Varför',
    },
}

/** Hero of the goals pages that have a banner; the same photo as the election pages, whose section this is. */
export const goalsHero: { alt: Record<Lang, string>; heroImage: string; mobileHeroImage: string } = {
    alt: {
        en: 'Lauri Lavanti stands on a lawn in front of apartment buildings with his hands in his pockets, wearing a navy blazer and a floral shirt.',
        fi: 'Lauri Lavanti seisoo nurmikolla kerrostalojen edessä kädet taskuissa, yllään tummansininen pikkutakki ja kukkakuvioinen paita.',
        sv: 'Lauri Lavanti står på en gräsmatta framför flervåningshus med händerna i fickorna, klädd i en marinblå kavaj och en blommig skjorta.',
    },
    heroImage: 'Lauri-Lavanti-kerrostalopihalla-kadet-taskuissa-hero-pysty-v2',
    mobileHeroImage: 'Lauri-Lavanti-kerrostalopihalla-kadet-taskuissa-hero-vaaka',
}
