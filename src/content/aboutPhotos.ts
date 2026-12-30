import type { StripPhoto } from './photoStrips'

export type AboutPhotoGroup = 'early' | 'later'

export type TimelinePhoto = StripPhoto & {
    /** Which of the two about-page grids the photo belongs to. */
    group: AboutPhotoGroup
    /** Year the photo was taken; every caption starts with it. */
    year: number
}

/**
 * About page photos: five photos from childhood to 2020, in chronological order, shown as two
 * grids in the "roots and everyday life" section. Portrait sources were pre-cropped to 4:3
 * (`-vaaka` slugs).
 */
export const aboutPhotos: TimelinePhoto[] = [
    {
        alt: {
            en: 'A boy in a red life vest sitting in a boat, looking out over a calm sea with a wooded shore behind.',
            fi: 'Poika punaisessa pelastusliivissä istuu veneessä ja katsoo tyyntä merta, taustalla metsäinen ranta.',
            sv: 'En pojke i röd flytväst sitter i en båt och ser ut över ett stilla hav, med en skogsklädd strand bakom.',
        },
        caption: {
            en: '2005 – On the way to the island cottage',
            fi: '2005 – Matkalla saareen mökille',
            sv: '2005 – På väg till stugan på ön',
        },
        group: 'early',
        slug: 'Lauri-Lavanti-veneessa-2005',
        widths: [400, 800],
        year: 2005,
    },
    {
        alt: {
            en: 'A teenager with long hair playing a bass guitar alone on a dark stage, a music stand beside him.',
            fi: 'Pitkähiuksinen teini soittaa bassoa yksin pimeällä lavalla, vieressä nuottiteline.',
            sv: 'En tonåring med långt hår spelar basgitarr ensam på en mörk scen, med ett notställ bredvid.',
        },
        caption: {
            en: '2007 – Playing bass in a band',
            fi: '2007 – Basistina bändissä',
            sv: '2007 – Basist i ett band',
        },
        group: 'early',
        slug: 'Lauri-Lavanti-basisti-2007-vaaka',
        widths: [400, 800, 1200],
        year: 2007,
    },
    {
        alt: {
            en: 'Lauri Lavanti in a green beret and camouflage uniform in front of a red-brick barracks wall.',
            fi: 'Lauri Lavanti vihreässä baskerissa ja maastopuvussa punatiilisen kasarmin seinän edessä.',
            sv: 'Lauri Lavanti i grön basker och kamouflageuniform framför en kasernvägg i rött tegel.',
        },
        caption: {
            en: '2011 – Military service',
            fi: '2011 – Varusmiespalvelus',
            sv: '2011 – Värnplikt',
        },
        group: 'early',
        slug: 'Lauri-Lavanti-varusmies-2011-vaaka',
        widths: [400, 800, 1200],
        year: 2011,
    },
    {
        alt: {
            en: 'Lauri Lavanti in a navy number 54 jersey and helmet running onto the field, cheerleaders blurred behind him.',
            fi: 'Lauri Lavanti tummansinisessä pelipaidassa numero 54 ja kypärässä juoksee kentälle, taustalla cheerleadereita.',
            sv: 'Lauri Lavanti i marinblå tröja med nummer 54 och hjälm springer in på planen, med cheerleaders suddigt bakom.',
        },
        caption: {
            en: '2015 – Finland student national team, Finland–Japan',
            fi: '2015 – Opiskelijamaajoukkueessa, Suomi–Japani',
            sv: '2015 – I studentlandslaget, Finland–Japan',
        },
        group: 'later',
        photographer: 'Jari Turunen',
        slug: 'Lauri-Lavanti-maajoukkue-Suomi-Japani-2015-vaaka',
        widths: [400],
        year: 2015,
    },
    {
        alt: {
            en: 'Lauri Lavanti in a green jacket bending over a small child in a yellow overall and helmet on a balance bike in a yard.',
            fi: 'Lauri Lavanti vihreässä takissa kumartuu pienen keltahaalarisen ja kypäräpäisen lapsen puoleen potkupyörällä pihalla.',
            sv: 'Lauri Lavanti i grön jacka böjer sig över ett litet barn i gul overall och hjälm på en springcykel på en gård.',
        },
        caption: {
            en: '2020 – First balance-bike lessons',
            fi: '2020 – Potkupyöräharjoituksia esikoisen kanssa',
            sv: '2020 – Springcykelövningar med äldsta barnet',
        },
        group: 'later',
        slug: 'Lauri-Lavanti-ja-esikoinen-potkupyoralla-2020-vaaka',
        widths: [400, 800, 1200],
        year: 2020,
    },
]

/** The photos split by grid, each in chronological order. */
export const aboutPhotosByGroup: Record<AboutPhotoGroup, TimelinePhoto[]> = {
    early: aboutPhotos.filter(({ group }) => group === 'early'),
    later: aboutPhotos.filter(({ group }) => group === 'later'),
}
