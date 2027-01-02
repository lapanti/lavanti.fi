import type { Lang } from './nav'

/**
 * Template strings of the goals pages (.agents/specs/goals/spec.md). The text of the
 * goals themselves lives in the `goals` collection, src/content/goals/<unit>/. The
 * section's own name is `breadcrumbLabels.goals` in src/lib/breadcrumbs.ts.
 */

/** A theme's place in the campaign story: what the rest stands on, one of its pillars, or what they carry. */
export type GoalsTier = 'foundation' | 'goal' | 'pillar'
export type GoalsPillar = 1 | 2 | 3

/** Ground and ink of a pillar, the same tone as its block on the home page (frontPage/Pillar.astro). */
export const goalsPillarTones: Record<GoalsPillar, 'aqua' | 'oat' | 'peach'> = { 1: 'oat', 2: 'peach', 3: 'aqua' }

interface GoalsLabels {
    /** Heading of the hub's list of goals about AI, across the themes. */
    aiGoals: string
    /** "Lisäksi": the theme's minor measures. */
    also: string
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
    /** Lead-in to a theme's first goal on its hub card. */
    firstGoal: string
    /** Link to the full-text page. */
    fullText: string
    /** Title suffix of the full-text page: "<hub title>: koko teksti". */
    fullTextTitle: string
    /** Heading of the goals list in the home page's block of the goal theme. */
    goalThemeGoals: string
    /** Accessible name of the jump list on a theme page. */
    jumpList: string
    next: string
    /** Heading of the goals list in a pillar block of the home and election pages; Finnish names the pillar. */
    pillarGoals: (pillar: GoalsPillar) => string
    /** Link from a pillar's theme page back to the pillar on the home page: "Pilari yksi etusivulla". */
    pillarHome: (tier: string) => string
    previous: string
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
    /** Accessible name of the previous/next links. */
    themeNav: string
    /** Eyebrow of the hub's theme cards. */
    themes: string
    /** Heading of the hub's theme cards: the three bands they are grouped in. */
    themesHeading: string
    /** Tier label of a theme: the eyebrow of its page, its hub card and its full-text section. */
    tier: (tier: GoalsTier, pillar: GoalsPillar | null) => string
    updated: string
    /** "Miksi" */
    why: string
}

/** `pillars`: the bare word, then the three numbered pillars, worded as the home page's Pillar eyebrows. */
const tierLabel =
    (foundation: string, pillars: [string, string, string, string], goal: string): GoalsLabels['tier'] =>
    (tier, pillar) =>
        tier === 'pillar' ? pillars[pillar ?? 0] : tier === 'goal' ? goal : foundation

/** The Finnish pillar lists are headed by the pillar's subject: economy, education, freedom. */
const PILLAR_GOALS_FI: Record<GoalsPillar, string> = {
    1: 'Tavoitteeni taloudelle',
    2: 'Tavoitteeni sivistykselle',
    3: 'Tavoitteeni vapaudelle',
}

export const goalsLabels: Record<Lang, GoalsLabels> = {
    en: {
        aiGoals: 'AI in my goals',
        also: 'Also',
        commitments: 'What I will do in Parliament',
        copied: 'Link copied',
        copyLink: (title) => `Copy link to the goal: ${title}`,
        downloadMarkdown: 'Markdown (.md)',
        downloadPdf: 'PDF',
        downloads: 'Download all goals',
        firstGoal: 'First goal:',
        fiscalLink: 'See the costing',
        fullText: 'Read all goals on one page',
        fullTextTitle: 'full text',
        goalThemeGoals: 'My goals in this theme',
        jumpList: 'On this page',
        next: 'Next',
        pillarGoals: () => 'My goals in this pillar',
        pillarHome: (tier) => `${tier} on the front page`,
        previous: 'Previous',
        price: 'Cost',
        proof: 'Track record',
        related: 'Read more',
        sameTheme: 'Other goals in this theme',
        source: 'Source',
        sources: 'Sources',
        table: 'Table',
        themeNav: 'Other themes',
        themes: 'Themes',
        themesHeading: 'Foundation, pillars and goal',
        tier: tierLabel('Foundation', ['Pillar', 'Pillar one', 'Pillar two', 'Pillar three'], 'The goal'),
        updated: 'Updated',
        why: 'Why',
    },
    fi: {
        aiGoals: 'Tekoäly tavoitteissani',
        also: 'Lisäksi',
        commitments: 'Mitä teen eduskunnassa',
        copied: 'Linkki kopioitu',
        copyLink: (title) => `Kopioi linkki tavoitteeseen: ${title}`,
        downloadMarkdown: 'Markdown (.md)',
        downloadPdf: 'PDF',
        downloads: 'Lataa kaikki tavoitteet',
        firstGoal: 'Ensimmäinen tavoite:',
        fiscalLink: 'Katso laskelma',
        fullText: 'Lue kaikki tavoitteet yhdeltä sivulta',
        fullTextTitle: 'koko teksti',
        goalThemeGoals: 'Tavoitteeni tässä teemassa',
        jumpList: 'Tällä sivulla',
        next: 'Seuraava',
        pillarGoals: (pillar) => PILLAR_GOALS_FI[pillar],
        pillarHome: (tier) => `${tier} etusivulla`,
        previous: 'Edellinen',
        price: 'Hinta',
        proof: 'Näyttö',
        related: 'Lue lisää',
        sameTheme: 'Muut tämän teeman tavoitteet',
        source: 'Lähde',
        sources: 'Lähteet',
        table: 'Taulukko',
        themeNav: 'Muut teemat',
        themes: 'Teemat',
        themesHeading: 'Perusta, pilarit ja määränpää',
        tier: tierLabel('Perusta', ['Pilari', 'Pilari yksi', 'Pilari kaksi', 'Pilari kolme'], 'Määränpää'),
        updated: 'Päivitetty',
        why: 'Miksi',
    },
    sv: {
        aiGoals: 'AI i mina mål',
        also: 'Dessutom',
        commitments: 'Det här gör jag i riksdagen',
        copied: 'Länken kopierad',
        copyLink: (title) => `Kopiera länk till målet: ${title}`,
        downloadMarkdown: 'Markdown (.md)',
        downloadPdf: 'PDF',
        downloads: 'Ladda ner alla mål',
        firstGoal: 'Första målet:',
        fiscalLink: 'Se kalkylen',
        fullText: 'Läs alla mål på en sida',
        fullTextTitle: 'hela texten',
        goalThemeGoals: 'Mina mål i det här temat',
        jumpList: 'På den här sidan',
        next: 'Nästa',
        pillarGoals: () => 'Mina mål i den här pelaren',
        pillarHome: (tier) => `${tier} på startsidan`,
        previous: 'Föregående',
        price: 'Pris',
        proof: 'Det här har jag gjort',
        related: 'Läs mer',
        sameTheme: 'Andra mål i det här temat',
        source: 'Källa',
        sources: 'Källor',
        table: 'Tabell',
        themeNav: 'Andra teman',
        themes: 'Teman',
        themesHeading: 'Grunden, pelarna och målet',
        tier: tierLabel('Grunden', ['Pelare', 'Pelare ett', 'Pelare två', 'Pelare tre'], 'Målet'),
        updated: 'Uppdaterad',
        why: 'Varför',
    },
}

/** Hero of every goals page; the same photo as the election pages, whose section this is. */
export const goalsHero: { alt: Record<Lang, string>; heroImage: string; mobileHeroImage: string } = {
    alt: {
        en: 'Lauri Lavanti stands on a lawn in front of apartment buildings with his hands in his pockets, wearing a navy blazer and a floral shirt.',
        fi: 'Lauri Lavanti seisoo nurmikolla kerrostalojen edessä kädet taskuissa, yllään tummansininen pikkutakki ja kukkakuvioinen paita.',
        sv: 'Lauri Lavanti står på en gräsmatta framför flervåningshus med händerna i fickorna, klädd i en marinblå kavaj och en blommig skjorta.',
    },
    heroImage: 'Lauri-Lavanti-kerrostalopihalla-kadet-taskuissa-hero-pysty-v2',
    mobileHeroImage: 'Lauri-Lavanti-kerrostalopihalla-kadet-taskuissa-hero-vaaka',
}
