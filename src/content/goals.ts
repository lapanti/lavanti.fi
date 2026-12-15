import type { Lang } from './nav'

/**
 * Template strings of the goals pages (.agents/specs/goals/spec.md). The text of the
 * goals themselves lives in the `goals` collection, src/content/goals/<unit>/. The
 * section's own name is `breadcrumbLabels.goals` in src/lib/breadcrumbs.ts.
 */
interface GoalsLabels {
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
    /** Eyebrow of a theme page: "Tavoitteeni 2/6". */
    eyebrow: (n: number, total: number) => string
    /** Link from a goal's price line and from the hub to the fiscal page. */
    fiscalLink: string
    /** Lead-in to a theme's first goal on its hub card. */
    firstGoal: string
    /** Link to the full-text page. */
    fullText: string
    /** Title suffix of the full-text page: "<hub title>: koko teksti". */
    fullTextTitle: string
    /** Accessible name of the jump list on a theme page. */
    jumpList: string
    next: string
    previous: string
    /** "Hinta" */
    price: string
    /** "Näyttö": what the candidate has already done. */
    proof: string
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
    /** Heading of the hub's theme cards, with the number of themes. */
    themesHeading: (total: number) => string
    updated: string
    /** "Miksi" */
    why: string
}

export const goalsLabels: Record<Lang, GoalsLabels> = {
    en: {
        also: 'Also',
        commitments: 'What I will do in Parliament',
        copied: 'Link copied',
        copyLink: (title) => `Copy link to the goal: ${title}`,
        downloadMarkdown: 'Markdown (.md)',
        downloadPdf: 'PDF',
        downloads: 'Download all goals',
        eyebrow: (n, total) => `My goals ${n}/${total}`,
        firstGoal: 'First goal:',
        fiscalLink: 'See the costing',
        fullText: 'Read all goals on one page',
        fullTextTitle: 'full text',
        jumpList: 'On this page',
        next: 'Next',
        previous: 'Previous',
        price: 'Cost',
        proof: 'Track record',
        source: 'Source',
        sources: 'Sources',
        table: 'Table',
        themeNav: 'Other themes',
        themes: 'Themes',
        themesHeading: (total) => `My goals in ${total} themes`,
        updated: 'Updated',
        why: 'Why',
    },
    fi: {
        also: 'Lisäksi',
        commitments: 'Mitä teen eduskunnassa',
        copied: 'Linkki kopioitu',
        copyLink: (title) => `Kopioi linkki tavoitteeseen: ${title}`,
        downloadMarkdown: 'Markdown (.md)',
        downloadPdf: 'PDF',
        downloads: 'Lataa kaikki tavoitteet',
        eyebrow: (n, total) => `Tavoitteeni ${n}/${total}`,
        firstGoal: 'Ensimmäinen tavoite:',
        fiscalLink: 'Katso laskelma',
        fullText: 'Lue kaikki tavoitteet yhdeltä sivulta',
        fullTextTitle: 'koko teksti',
        jumpList: 'Tällä sivulla',
        next: 'Seuraava',
        previous: 'Edellinen',
        price: 'Hinta',
        proof: 'Näyttö',
        source: 'Lähde',
        sources: 'Lähteet',
        table: 'Taulukko',
        themeNav: 'Muut teemat',
        themes: 'Teemat',
        themesHeading: (total) => `Tavoitteeni ${total} teemassa`,
        updated: 'Päivitetty',
        why: 'Miksi',
    },
    sv: {
        also: 'Dessutom',
        commitments: 'Det här gör jag i riksdagen',
        copied: 'Länken kopierad',
        copyLink: (title) => `Kopiera länk till målet: ${title}`,
        downloadMarkdown: 'Markdown (.md)',
        downloadPdf: 'PDF',
        downloads: 'Ladda ner alla mål',
        eyebrow: (n, total) => `Mina mål ${n}/${total}`,
        firstGoal: 'Första målet:',
        fiscalLink: 'Se kalkylen',
        fullText: 'Läs alla mål på en sida',
        fullTextTitle: 'hela texten',
        jumpList: 'På den här sidan',
        next: 'Nästa',
        previous: 'Föregående',
        price: 'Pris',
        proof: 'Det här har jag gjort',
        source: 'Källa',
        sources: 'Källor',
        table: 'Tabell',
        themeNav: 'Andra teman',
        themes: 'Teman',
        themesHeading: (total) => `Mina mål i ${total} teman`,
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
