import type { Lang } from './nav'

export interface Slogan {
    /** Fixed opening of the campaign slogan. */
    prefix: string
    /** Object of the slogan, shown emphasised after the prefix. */
    restingWord: string
    /** Plain-register candidacy line shown under the slogan, one entry per line. */
    candidacy: string[]
}

/** Label for the hero's call-to-action button, linking to the driving-theme section. */
export const heroCtaLabel: Record<Lang, string> = {
    en: 'Explore my platform',
    fi: 'Tutustu tavoitteisiini',
    sv: 'Utforska mitt program',
}

export const sloganContent: Record<Lang, Slogan> = {
    en: {
        candidacy: [
            'Lead developer with an MSc from Aalto · Kirkkonummi municipal councillor',
            "The Greens' parliamentary candidate · Uusimaa electoral district · 2027",
        ],
        prefix: 'Technology',
        restingWord: 'on our own terms',
    },
    fi: {
        candidacy: [
            'Johtava ohjelmistokehittäjä ja diplomi-insinööri Aallosta · Kirkkonummen kunnanvaltuutettu',
            'Vihreiden eduskuntavaaliehdokas · Uudenmaan vaalipiiri · 2027',
        ],
        prefix: 'Teknologiaa',
        restingWord: 'omilla ehdoillamme',
    },
    sv: {
        candidacy: [
            'Ledande programutvecklare och diplomingenjör från Aalto-universitetet · Kommunfullmäktigeledamot i Kyrkslätt',
            'De Grönas riksdagskandidat · Nylands valkrets · 2027',
        ],
        prefix: 'Teknik',
        restingWord: 'på våra egna villkor',
    },
}

/**
 * Front-page meta description: search and share snippets lead with the slogan. The
 * frontmatter description alone stays the hero paragraph, under the slogan h1.
 * scripts/checks/content.sh measures this composed string, not the bare description.
 */
export function frontPageMetaDescription(lang: Lang, description: string): string {
    const { prefix, restingWord } = sloganContent[lang]

    return `${prefix} ${restingWord}. ${description}`
}
