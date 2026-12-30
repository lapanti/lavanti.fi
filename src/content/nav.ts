export type Lang = 'en' | 'fi' | 'sv'

/** Every site language, Finnish first: the order of route params, hreflang lists and sitemaps. */
export const LANGS = ['fi', 'sv', 'en'] as const satisfies readonly Lang[]

/** BCP 47 locale for `Intl` date and number formatting in each site language. */
export const intlLocale: Record<Lang, string> = { en: 'en-GB', fi: 'fi-FI', sv: 'sv-SE' }

export const skipLinks: Record<Lang, { main: string; footer: string }> = {
    en: { footer: 'Skip to footer &#x27A1;', main: 'Skip to main content &#x27A1;' },
    fi: { footer: 'Siirry alatunnisteeseen &#x27A1;', main: 'Siirry pääsisältöön &#x27A1;' },
    sv: { footer: 'Hoppa till sidfoten &#x27A1;', main: 'Hoppa till huvudinnehållet &#x27A1;' },
}

/** Visible label of the mobile menu button, which is also the mobile nav's accessible name. */
export const menuLabel: Record<Lang, string> = {
    en: 'Menu',
    fi: 'Valikko',
    sv: 'Meny',
}

/** Accessible name of the desktop nav landmark, in the page's language. */
/** Accessible name for the header's group of language links. */
export const languageGroupLabel: Record<Lang, string> = {
    en: 'Language',
    fi: 'Kieli',
    sv: 'Språk',
}

export const mainNavLabel: Record<Lang, string> = {
    en: 'Main menu',
    fi: 'Päävalikko',
    sv: 'Huvudmeny',
}

export interface NavLink {
    /** Footer column for the link; the site column when unset. The header ignores it. */
    footerColumn?: 'contact'
    href: string
    label: string
    switchToLang?: Lang
    title: string
}

export const aboutHref: Record<Lang, string> = {
    en: '/en/about/',
    fi: '/fi/laurista/',
    sv: '/sv/om-lauri/',
}

export const navLinks: Record<Lang, NavLink[]> = {
    en: [
        { href: '/en/elections/', label: 'Elections', title: 'Parliamentary election 2027' },
        { href: aboutHref.en, label: 'About Lauri', title: 'About Lauri' },
        { href: '/en/recommendations/', label: 'Endorsements', title: 'Endorsements for Lauri' },
        { href: '/en/blog/', label: 'Writing', title: 'Writing' },
        { footerColumn: 'contact', href: '/en/contact/', label: 'Contact', title: 'Contact info' },
        { footerColumn: 'contact', href: '/en/newsletter/', label: 'Newsletter', title: 'Newsletter' },
        { href: '/fi/', label: 'FI', switchToLang: 'fi', title: 'Suomeksi' },
        { href: '/sv/', label: 'SV', switchToLang: 'sv', title: 'På svenska' },
        { href: '/en/', label: 'EN', switchToLang: 'en', title: 'In English' },
    ],
    fi: [
        { href: '/fi/eduskuntavaalit/', label: 'Vaalit', title: 'Eduskuntavaalit 2027' },
        { href: aboutHref.fi, label: 'Laurista', title: 'Laurista' },
        { href: '/fi/suositukset/', label: 'Suositukset', title: 'Suosituksia Laurista' },
        { href: '/fi/blog/', label: 'Kirjoitukset', title: 'Kirjoitukset' },
        { footerColumn: 'contact', href: '/fi/yhteystiedot/', label: 'Ota yhteyttä', title: 'Ota yhteyttä' },
        { footerColumn: 'contact', href: '/fi/uutiskirje/', label: 'Uutiskirje', title: 'Uutiskirje' },
        { href: '/fi/', label: 'FI', switchToLang: 'fi', title: 'Suomeksi' },
        { href: '/sv/', label: 'SV', switchToLang: 'sv', title: 'På svenska' },
        { href: '/en/', label: 'EN', switchToLang: 'en', title: 'In English' },
    ],
    sv: [
        { href: '/sv/riksdagsvalet/', label: 'Valet', title: 'Riksdagsvalet 2027' },
        { href: aboutHref.sv, label: 'Om Lauri', title: 'Om Lauri' },
        { href: '/sv/rekommendationer/', label: 'Rekommendationer', title: 'Rekommendationer om Lauri' },
        { href: '/sv/blog/', label: 'Inlägg', title: 'Inlägg' },
        { footerColumn: 'contact', href: '/sv/kontakt/', label: 'Kontakt', title: 'Kontaktuppgifter' },
        { footerColumn: 'contact', href: '/sv/nyhetsbrev/', label: 'Nyhetsbrev', title: 'Nyhetsbrev' },
        { href: '/fi/', label: 'FI', switchToLang: 'fi', title: 'Suomeksi' },
        { href: '/sv/', label: 'SV', switchToLang: 'sv', title: 'På svenska' },
        { href: '/en/', label: 'EN', switchToLang: 'en', title: 'In English' },
    ],
}
