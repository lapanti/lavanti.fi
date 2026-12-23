import type { AdoptionMunicipality } from '../lib/signAdoptions'
import type { Lang } from './nav'

/*
 * Strings for Adoptoi kyltti (spec: .agents/specs/sign-adoption/spec.md): the landing form, the
 * thanks page, the adopters wall, the personal pages and the confirmation email the CLI prints.
 * Finnish is the approved source; SV and EN are translations of it.
 *
 * Vocabulary in every language: donation and thanks, adopt, never buy, pay (for the donation),
 * sponsor, ad space or visibility. Type-only imports, so the CLI can load this file under
 * `node --experimental-strip-types`.
 */

/** 25 → "25", 27.5 → "27,50" in fi-FI or "27.50" in en-GB: cents only when there are any. */
const formatEuros = (euros: number, locale: 'en-GB' | 'fi-FI' | 'sv-FI'): string =>
    new Intl.NumberFormat(locale, { minimumFractionDigits: Number.isInteger(euros) ? 0 : 2 }).format(euros)

interface SignText {
    firstName: string
    lastName: string
    payer: string
    /** The label that runs along the top of the round sticker, over the name. */
    sticker: string
}

const FI_SIGN_TEXT: SignText = {
    firstName: 'Lauri',
    lastName: 'Lavanti',
    payer: 'Mainoksen maksaja: Digitaalisen itsenäisyyden puolesta ry',
    sticker: 'Tämän kyltin adoptoi',
}

/**
 * Text on the sign graphic and the share images. The Swedish page shows a Swedish sign; the
 * English page shows the Finnish one, since there is no English sign, with the sticker label
 * in English so the reader knows what the name means.
 */
export const SIGN_TEXT: Record<Lang, SignText> = {
    en: { ...FI_SIGN_TEXT, sticker: 'This sign was adopted by' },
    fi: FI_SIGN_TEXT,
    sv: {
        firstName: 'Lauri',
        lastName: 'Lavanti',
        payer: 'Annonsens betalare: Digitaalisen itsenäisyyden puolesta ry',
        sticker: 'Den här skylten adopterades av',
    },
}

export const MOBILEPAY_NUMBER = '46492'
/** The support association's account, for donors without MobilePay. */
export const ASSOCIATION_NAME = 'Digitaalisen itsenäisyyden puolesta ry'
export const ASSOCIATION_IBAN = 'FI61 5780 3820 2478 06'
/** Title of the invoice sent to a company; the owner copies it from `npm run adoptions`. */
export const INVOICE_TITLE = 'Lahjoitus vaalikeräykseen (Adoptoi kyltti)'

interface MailInput {
    company: boolean
    /** Null for a donation without a name on the sign. */
    name: null | string
    quantity: number
    ref: string
}

interface AdoptionLocale {
    form: {
        /** Always visible under the total: who receives the donation, with a finance page link. */
        association: { href: string; link: string; text: string }
        billingAddress: string
        businessId: string
        chip: (n: number, euros: number) => string
        /** The per-sign price under a multi-sign package. */
        chipPerSign: (euros: number) => string
        chipsLegend: string
        companyDeclaration: string
        companySummary: string
        companyName: string
        /** Under the company toggle: says that it opens the company fields. */
        companyHint: string
        consentPage: (path: string) => string
        consentPerson: string
        consentPersonCompany: string
        consentPrint: (n: number) => string
        consentPublic: string
        cta: (n: number) => string
        email: string
        emailHint: string
        /** Shown when the function answers with an error code. */
        errors: Record<string, string>
        liveCount: (n: number) => string
        liveNames: (names: string) => string
        /** The optional "Miksi adoptoin?", sent with the form. */
        message: { hint: string; label: string }
        municipality: string
        municipalityHint: string
        municipalityOptions: Record<AdoptionMunicipality, string>
        nameCounter: (used: number, max: number) => string
        nameLabel: string
        /** Above the submit button: what happens after sending. */
        nextStep: (euros: number) => string
        nextStepCompany: (euros: number) => string
        nextStepCompanyFallback: (euros: number) => string
        price: string
        privacyHref: string
        privacyLink: string
        requiredNote: string
        revokeNote: string
        sending: string
        submitHint: string
        submitHintUnnamed: string
        total: (euros: number) => string
        /** The opt-out under the name field, and one sentence saying signs can be supported without a name. */
        unnamed: { hint: string; label: string }
    }
    /** Path prefix of the personal pages: `<base><slug>/`. */
    base: string
    euros: (n: number) => string
    join: { href: string; label: string; lead: string }
    mail: (input: MailInput) => { body: string; subject: string }
    mobilePay: {
        copied: string
        copyNumber: string
        copyRef: string
        donate: (euros: number) => string
        open: string
        /** Shown in the MobilePay app for an online payment; 3–100 characters. */
        paymentDescription: string
        qrAlt: string
        refNote: (ref: string) => string
    }
    personal: {
        cta: string
        description: (name: string) => string
        ogEmphasis: string
        pageTitle: (name: string) => string
        title: (name: string) => string
    }
    sign: {
        figureLabel: string
        finePrint: string
        ghostName: string
        /** Caption line before the fine print: the sign can be zoomed. */
        zoomHint: string
    }
    thanks: {
        /** First heading on the payment step; the amount follows the sign count. */
        almost: (euros: number) => string
        companyInvoice: string
        /** The company's way on from the payment step, in place of "Lahjoitin". */
        continue: string
        donated: string
        /** For a donor without MobilePay: a bank transfer to the association, ref as the message. */
        fallback: { lead: string; message: (ref: string) => string; recipient: string }
        invalid: string
        invalidLink: string
        missingName: string
        next: string
        /** MobilePay online: the button, and the status lines when the donor comes back from the app. */
        online: {
            checking: string
            donate: (euros: number) => string
            failed: string
            slow: string
            unavailable: string
        }
        share: {
            copyImage: string
            copyText: string
            cta: string
            download: string
            /** The share copy follows the sign count: "Adoptoin 5 Lauri Lavannin vaalikylttiä". */
            headline: (n: number) => string
            imageAlt: (name: string, n: number) => string
            inApp: string
            text: (n: number) => string
            /** A donation without a name on the sign: no sticker, so no "my name" wording. */
            unnamed: { headline: string; imageAlt: string; text: string }
        }
    }
    wall: {
        adoptersHeading: string
        count: (n: number) => string
        messagesHeading: string
        municipalities: string
        other: string
    }
}

const fiMunicipalities: Record<AdoptionMunicipality, string> = {
    askola: 'Askola',
    'ei-toivetta': 'Ei toivetta',
    espoo: 'Espoo',
    hanko: 'Hanko',
    hyvinkaa: 'Hyvinkää',
    inkoo: 'Inkoo',
    jarvenpaa: 'Järvenpää',
    karkkila: 'Karkkila',
    kauniainen: 'Kauniainen',
    kerava: 'Kerava',
    kirkkonummi: 'Kirkkonummi',
    lapinjarvi: 'Lapinjärvi',
    lohja: 'Lohja',
    loviisa: 'Loviisa',
    mantsala: 'Mäntsälä',
    myrskyla: 'Myrskylä',
    nurmijarvi: 'Nurmijärvi',
    pornainen: 'Pornainen',
    porvoo: 'Porvoo',
    pukkila: 'Pukkila',
    raasepori: 'Raasepori',
    sipoo: 'Sipoo',
    siuntio: 'Siuntio',
    tuusula: 'Tuusula',
    vantaa: 'Vantaa',
    vihti: 'Vihti',
}

const svMunicipalities: Record<AdoptionMunicipality, string> = {
    askola: 'Askola',
    'ei-toivetta': 'Ingen önskan',
    espoo: 'Esbo',
    hanko: 'Hangö',
    hyvinkaa: 'Hyvinge',
    inkoo: 'Ingå',
    jarvenpaa: 'Träskända',
    karkkila: 'Högfors',
    kauniainen: 'Grankulla',
    kerava: 'Kervo',
    kirkkonummi: 'Kyrkslätt',
    lapinjarvi: 'Lappträsk',
    lohja: 'Lojo',
    loviisa: 'Lovisa',
    mantsala: 'Mäntsälä',
    myrskyla: 'Mörskom',
    nurmijarvi: 'Nurmijärvi',
    pornainen: 'Borgnäs',
    porvoo: 'Borgå',
    pukkila: 'Pukkila',
    raasepori: 'Raseborg',
    sipoo: 'Sibbo',
    siuntio: 'Sjundeå',
    tuusula: 'Tusby',
    vantaa: 'Vanda',
    vihti: 'Vichtis',
}

const fiEuros = (n: number) => `${n} €`

export const adoptionContent: Record<Lang, AdoptionLocale> = {
    en: {
        base: '/en/adopt/',
        euros: (n) => `€${n}`,
        form: {
            association: {
                href: '/en/elections/campaign-finance/',
                link: 'Read how my campaign is funded.',
                text: 'Digitaalisen itsenäisyyden puolesta ry is my support association, which runs the fundraiser and pays for the signs.',
            },
            billingAddress: 'Billing address (email or e-invoice address)',
            businessId: 'Business ID (Y-tunnus)',
            chip: (n, euros) => `${n} ${n === 1 ? 'sign' : 'signs'} · €${euros}`,
            chipPerSign: (euros) => `€${formatEuros(euros, 'en-GB')} per sign`,
            chipsLegend: 'How many signs will you adopt?',
            companyDeclaration:
                'The company is Finnish and is not a public body or controlled by the state, a municipality or a wellbeing services county.',
            companyHint: 'Opens fields for the company name, business ID and billing address',
            companyName: 'Company name',
            companySummary: 'I am donating as a company',
            consentPage: (path) =>
                `I want my own page at lavanti.fi${path}. The page is public, and your name and message stay in the site's public change history even if the page is removed. You can ask for the page to be removed at any time.`,
            consentPerson: 'The name is my own name. I am 18 or older.',
            consentPersonCompany: 'The name is my own name or the name of a company I may represent. I am 18 or older.',
            consentPrint: (n) =>
                n > 1
                    ? "I give permission to write my name on Lauri Lavanti's election signs. I know that my name on the signs shows that I support his candidacy."
                    : "I give permission to write my name on Lauri Lavanti's election sign. I know that my name on the sign shows that I support his candidacy.",
            consentPublic: 'My name may appear in the list of adopters on this page.',
            cta: (n) => (n > 1 ? `Adopt ${n} signs` : 'Adopt a sign'),
            email: 'Email',
            emailHint:
                'We send you a confirmation, get in touch if we have a question about the name, and tell you when the signs are in place.',
            errors: {
                billing_address: 'Check the billing address.',
                business_id: 'Check the business ID.',
                company_name: 'Check the company name.',
                consent_company: 'Confirm the statement about the company.',
                consent_print: 'Give permission to write the name on the sign and confirm that it is your own name.',
                email: 'Check the email address.',
                lomake: 'Sending the form failed. Please try again.',
                message: 'The message can be at most 140 characters.',
                municipality: 'Choose a municipality or "No preference".',
                palvelu: 'Adopting a sign does not work right now. Please try again shortly or email lauri@lavanti.fi.',
                quantity: 'Choose a sign package.',
                sign_name:
                    'Check the name: 2 to 24 letters, spaces, hyphens, apostrophes or full stops. Digits and "&" only for a company.',
                suljettu: 'Campaign sign adoptions are closed.',
                varmistus: 'The check failed. Please try again.',
            },
            liveCount: (n) => `${n} ${n === 1 ? 'sign' : 'signs'} adopted so far.`,
            liveNames: (names) => `Most recent adopters: ${names}.`,
            message: {
                hint: 'Up to 140 characters. The message appears on the page only after we have checked it, and only if you allowed your name to be shown.',
                label: 'Why am I adopting? (optional)',
            },
            municipality: 'In which municipality would you like your sign to stand?',
            municipalityHint: 'We take your wish into account, but we cannot promise a spot.',
            municipalityOptions: { ...fiMunicipalities, 'ei-toivetta': 'No preference' },
            nameCounter: (used, max) => `${used}/${max}`,
            nameLabel: 'Name for the sign',
            nextStep: (euros) => `Next, you donate €${euros} with MobilePay.`,
            nextStepCompany: (euros) => `Next, we send an invoice for €${euros} to the billing address you gave.`,
            nextStepCompanyFallback: (euros) =>
                `Your donation is €${euros}. If you entered a company name, we send an invoice to your billing address. Otherwise, you donate with MobilePay.`,
            price: '€30 = one sign with your name',
            privacyHref: '/en/privacy-policy/',
            privacyLink: 'Read the privacy policy.',
            requiredNote: 'Fields marked with an asterisk (*) are required.',
            revokeNote:
                'You can withdraw your permission at any time by replying to our confirmation email or writing to lauri@lavanti.fi. If you withdraw permission to use your name, we cover the name on the sign and remove it from the website.',
            sending: 'Sending…',
            submitHint: 'Fill in the name and email and tick the permission box to send.',
            submitHintUnnamed: 'Fill in your email to send.',
            total: (euros) => `Your donation: €${euros}`,
            unnamed: {
                hint: 'You can also support signs without your name on them.',
                label: "I don't want my name on the sign",
            },
        },
        join: { href: '/en/join/', label: 'lavanti.fi/en/join', lead: 'Join in:' },
        mail: ({ company, name, quantity, ref }) => ({
            body: [
                'Hello,',
                '',
                name === null
                    ? `thank you for supporting ${quantity > 1 ? `${quantity} of my roadside signs` : 'my roadside sign'}! We have received your donation (${ref}). As you wished, your name will not go on ${quantity > 1 ? 'the signs' : 'the sign'}.`
                    : `thank you for adopting ${quantity > 1 ? `${quantity} of my roadside signs` : 'my roadside sign'}! We have received your donation (${ref}), and ${company ? 'the name' : 'your name'} "${name}" will go on ${quantity > 1 ? 'each sign' : 'the sign'}.`,
                '',
                company ? 'The invoice is on its way to the billing address you gave.' : '',
                'You are now helping take digital independence to Parliament. The signs go up in Uusimaa in spring before the election, and we will let you know when they are in place.',
                '',
                name === null
                    ? ''
                    : 'You can withdraw your permission to use the name at any time by replying to this message. We then cover the name on the sign and remove it from the website.',
                '',
                'Best wishes,',
            ]
                .filter((line, i, all) => line !== '' || all[i - 1] !== '')
                .join('\n'),
            subject:
                name === null
                    ? 'Thank you for supporting the signs'
                    : quantity > 1
                      ? 'Congratulations on your newly adopted signs'
                      : 'Congratulations on your newly adopted sign',
        }),
        mobilePay: {
            copied: 'Copied',
            copyNumber: 'Copy the number',
            copyRef: 'Copy the message',
            donate: (euros) => `Donate €${euros} with MobilePay to number 46492.`,
            open: 'Open MobilePay',
            paymentDescription: 'Donation to the election fundraiser (Adopt a sign)',
            qrAlt: 'MobilePay QR code for number 46492',
            refNote: (ref) => `Write ${ref} as the message so we can find your donation.`,
        },
        personal: {
            cta: 'Adopt a sign too',
            description: (name) =>
                `${name} adopted one of Lauri Lavanti's election signs. Lauri wants to bring to Parliament the expertise to keep Finland's most important digital services from hinging on a single decision made abroad.`,
            ogEmphasis: 'adopted a sign',
            pageTitle: (name) => `${name} adopted a sign`,
            title: (name) => `${name} adopted a sign`,
        },
        sign: {
            figureLabel: 'Illustration of the election sign with your name on a round sticker',
            finePrint: 'Illustration. The final sign may differ from the picture.',
            ghostName: 'Your name',
            zoomHint: 'Point at the sign or tap it to see it closer.',
        },
        thanks: {
            almost: (euros) => `Almost done: donate €${euros} with MobilePay`,
            companyInvoice:
                'We will send an invoice to the billing address you gave. The invoice has no VAT because this is a donation.',
            continue: 'Continue',
            donated: 'I donated',
            fallback: {
                lead: 'No MobilePay? Make a bank transfer:',
                message: (ref) => `Message: ${ref}, so we can match the donation to your sign.`,
                recipient: 'Recipient',
            },
            invalid: 'This link is missing some details.',
            invalidLink: 'Go back and adopt a sign',
            missingName: 'Type the name again to see your sign.',
            next: 'We will check the donation and send a confirmation to your email.',
            online: {
                checking: 'Checking your donation with MobilePay…',
                donate: (euros) => `Donate €${euros} with MobilePay`,
                failed: 'The donation was not completed, and nothing was taken from your account. You can try again.',
                slow: 'We have not heard back from MobilePay yet. If you approved the donation, you can see it in your MobilePay app. We will send a confirmation to your email once we have checked it.',
                unavailable: 'MobilePay is not responding right now. Use number 46492 below.',
            },
            share: {
                copyImage: 'Copy the image',
                copyText: 'Copy the text',
                cta: 'Adopt one too: lavanti.fi/en/adopt',
                download: 'Download the image',
                headline: (n) =>
                    n > 1
                        ? `I adopted ${n} of Lauri Lavanti's election signs`
                        : "I adopted one of Lauri Lavanti's election signs",
                imageAlt: (name, n) =>
                    n > 1
                        ? `Share image: ${name} adopted ${n} of Lauri Lavanti's election signs`
                        : `Share image: ${name} adopted one of Lauri Lavanti's election signs`,
                inApp: 'Open the page in your browser to save the image.',
                text: (n) =>
                    `${n > 1 ? `I adopted ${n} of Lauri Lavanti's election signs, and this spring they will stand by the roadside with my name on them.` : "I adopted one of Lauri Lavanti's election signs, and this spring it will stand by the roadside with my name on it."} I back Lauri because Finland's most important digital services must not hinge on a single decision made abroad. Lauri is a lead developer and the Greens' parliamentary candidate in Uusimaa. Adopt one too: lavanti.fi/en/adopt`,
                unnamed: {
                    headline: "I supported Lauri Lavanti's election signs",
                    imageAlt: "Share image: I supported Lauri Lavanti's election signs",
                    text: "I supported Lauri Lavanti's election signs because Finland's most important digital services must not hinge on a single decision made abroad. Lauri is a lead developer and the Greens' parliamentary candidate in Uusimaa. Adopt one too: lavanti.fi/en/adopt",
                },
            },
        },
        wall: {
            adoptersHeading: 'Adopters',
            count: (n) => `${n} ${n === 1 ? 'sign' : 'signs'} adopted so far.`,
            messagesHeading: 'Why I adopted',
            municipalities: 'Requested municipalities:',
            other: 'other municipalities',
        },
    },
    fi: {
        base: '/fi/adoptoi/',
        euros: fiEuros,
        form: {
            association: {
                href: '/fi/eduskuntavaalit/vaalirahoitus/',
                link: 'Lue, miten kampanjani rahoitetaan.',
                text: 'Digitaalisen itsenäisyyden puolesta ry on tukiyhdistykseni, joka järjestää vaalikeräyksen ja maksaa kyltit.',
            },
            billingAddress: 'Laskutusosoite (sähköposti tai verkkolaskuosoite)',
            businessId: 'Y-tunnus',
            chip: (n, euros) => `${n} ${n === 1 ? 'kyltti' : 'kylttiä'} · ${euros} €`,
            chipPerSign: (euros) => `${formatEuros(euros, 'fi-FI')} €/kyltti`,
            chipsLegend: 'Montako kylttiä adoptoit?',
            companyDeclaration:
                'Yritys on suomalainen, eikä se ole julkisyhteisö tai valtion, kunnan tai hyvinvointialueen määräysvallassa.',
            companyHint: 'Avaa kentät: yrityksen nimi, Y-tunnus ja laskutusosoite',
            companyName: 'Yrityksen nimi',
            companySummary: 'Lahjoitan yrityksenä',
            consentPage: (path) =>
                `Haluan oman sivun osoitteeseen lavanti.fi${path}. Sivu on julkinen, ja nimesi ja viestisi jäävät sivuston julkiseen muutoshistoriaan myös, jos sivu poistetaan. Voit pyytää sivun poistamista milloin tahansa.`,
            consentPerson: 'Nimi on oma nimeni. Olen täysi-ikäinen.',
            consentPersonCompany: 'Nimi on oma nimeni tai sen yrityksen nimi, jota saan edustaa. Olen täysi-ikäinen.',
            consentPrint: (n) =>
                n > 1
                    ? 'Annan luvan kirjoittaa nimeni Lauri Lavannin vaalikyltteihin. Tiedän, että nimeni kylteissä kertoo tukevani hänen ehdokkuuttaan.'
                    : 'Annan luvan kirjoittaa nimeni Lauri Lavannin vaalikylttiin. Tiedän, että nimeni kyltissä kertoo tukevani hänen ehdokkuuttaan.',
            consentPublic: 'Nimeni saa näkyä tämän sivun adoptoijien listalla.',
            cta: (n) => (n > 1 ? `Adoptoi ${n} kylttiä` : 'Adoptoi kyltti'),
            email: 'Sähköposti',
            emailHint:
                'Lähetämme vahvistuksen, otamme yhteyttä, jos nimessä on kysyttävää, ja kerromme, kun kyltit ovat paikoillaan.',
            errors: {
                billing_address: 'Tarkista laskutusosoite.',
                business_id: 'Tarkista Y-tunnus.',
                company_name: 'Tarkista yrityksen nimi.',
                consent_company: 'Vahvista yritystä koskeva vakuutus.',
                consent_print: 'Anna lupa nimen kirjoittamiseen kylttiin ja vahvista, että nimi on oma nimesi.',
                email: 'Tarkista sähköpostiosoite.',
                lomake: 'Lomakkeen lähetys epäonnistui. Yritä uudelleen.',
                message: 'Viestissä voi olla enintään 140 merkkiä.',
                municipality: 'Valitse kunta tai "Ei toivetta".',
                palvelu:
                    'Kyltin adoptointi ei juuri nyt onnistu. Yritä hetken päästä uudelleen tai lähetä viesti osoitteeseen lauri@lavanti.fi.',
                quantity: 'Valitse kylttipaketti.',
                sign_name:
                    'Tarkista nimi: vähintään 2 ja enintään 24 merkkiä, joissa on kirjaimia, välilyöntejä, yhdysmerkkejä, heittomerkkejä tai pisteitä. Numerot ja "&" vain yrityksen nimessä.',
                suljettu: 'Vaalikylttien adoptointi on päättynyt.',
                varmistus: 'Varmistus epäonnistui. Yritä uudelleen.',
            },
            liveCount: (n) => `Jo ${n} ${n === 1 ? 'kyltti' : 'kylttiä'} on adoptoitu.`,
            liveNames: (names) => `Viimeisimmät adoptoijat: ${names}.`,
            message: {
                hint: 'Enintään 140 merkkiä. Viesti näkyy sivulla vasta, kun olemme tarkistaneet sen, ja vain jos annoit luvan nimesi näyttämiseen.',
                label: 'Miksi adoptoin? (vapaaehtoinen)',
            },
            municipality: 'Missä kunnassa toivot kylttisi seisovan?',
            municipalityHint: 'Otamme toiveen huomioon, mutta paikkaa emme voi luvata.',
            municipalityOptions: fiMunicipalities,
            nameCounter: (used, max) => `${used}/${max}`,
            nameLabel: 'Nimi kylttiin',
            nextStep: (euros) => `Seuraavaksi lahjoitat ${euros} € MobilePayllä.`,
            nextStepCompany: (euros) => `Seuraavaksi lähetämme ${euros} euron laskun antamaasi laskutusosoitteeseen.`,
            nextStepCompanyFallback: (euros) =>
                `Lahjoituksesi on ${euros} €. Jos annoit yrityksen nimen, lähetämme laskun antamaasi laskutusosoitteeseen. Muuten lahjoitat MobilePayllä.`,
            price: '30 € = yksi kyltti, jossa on nimesi',
            privacyHref: '/fi/tietosuoja/',
            privacyLink: 'Lue tietosuojaseloste.',
            requiredNote: 'Tähdellä (*) merkityt kohdat ovat pakollisia.',
            revokeNote:
                'Voit perua luvan milloin tahansa vastaamalla vahvistusviestiimme tai kirjoittamalla osoitteeseen lauri@lavanti.fi. Jos perut luvan nimen käyttöön, peitämme nimen kyltistä ja poistamme sen sivustolta.',
            sending: 'Lähetetään…',
            submitHint: 'Täytä nimi ja sähköposti ja rastita lupa, niin voit lähettää.',
            submitHintUnnamed: 'Täytä sähköposti, niin voit lähettää.',
            total: (euros) => `Lahjoituksesi: ${euros} €`,
            unnamed: {
                hint: 'Voit tukea kylttejä myös ilman, että nimesi tulee niihin.',
                label: 'En halua nimeäni kylttiin',
            },
        },
        join: { href: '/fi/liity/', label: 'lavanti.fi/liity', lead: 'Liity mukaan:' },
        mail: ({ company, name, quantity, ref }) => ({
            body: [
                'Hei,',
                '',
                name === null
                    ? `kiitos, että tuet ${quantity > 1 ? `${quantity} tienvarsikylttiäni` : 'tienvarsikylttiäni'}! Lahjoituksesi (${ref}) on vastaanotettu. Toiveesi mukaan nimesi ei tule ${quantity > 1 ? 'kyltteihin' : 'kylttiin'}.`
                    : `kiitos, että adoptoit ${quantity > 1 ? `${quantity} tienvarsikylttiäni` : 'tienvarsikylttini'}! Lahjoituksesi (${ref}) on vastaanotettu, ja ${company ? 'nimi' : 'nimesi'} "${name}" tulee ${quantity > 1 ? 'jokaiseen kylttiin' : 'kylttiin'}.`,
                '',
                company ? 'Lasku on tulossa antamaasi laskutusosoitteeseen.' : '',
                'Olet nyt mukana viemässä digitaalista itsenäisyyttä eduskuntaan. Kyltit pystytetään Uudellamaalla keväällä ennen vaaleja, ja kerromme, kun kyltit ovat paikoillaan.',
                '',
                name === null
                    ? ''
                    : 'Voit perua luvan nimen käyttöön milloin tahansa vastaamalla tähän viestiin. Silloin peitämme nimen kyltistä ja poistamme sen sivustolta.',
                '',
                'Lämpimin terveisin',
            ]
                .filter((line, i, all) => line !== '' || all[i - 1] !== '')
                .join('\n'),
            subject:
                name === null
                    ? 'Kiitos, että tuet kylttejä'
                    : quantity > 1
                      ? 'Onnea uusista adoptiokylteistäsi'
                      : 'Onnea uudesta adoptiokyltistäsi',
        }),
        mobilePay: {
            copied: 'Kopioitu',
            copyNumber: 'Kopioi numero',
            copyRef: 'Kopioi tunniste',
            donate: (euros) => `Lahjoita ${euros} euroa MobilePayllä numerolla 46492.`,
            open: 'Avaa MobilePay',
            paymentDescription: INVOICE_TITLE,
            qrAlt: 'MobilePay-QR-koodi numeroon 46492',
            refNote: (ref) => `Kirjoita viestiksi ${ref}, niin löydämme lahjoituksesi.`,
        },
        personal: {
            cta: 'Adoptoi sinäkin kyltti',
            description: (name) =>
                `${name} adoptoi Lauri Lavannin vaalikyltin. Lauri haluaa viedä eduskuntaan osaamista, jotta Suomen tärkeimmät digipalvelut eivät olisi yhden ulkomaisen päätöksen varassa.`,
            ogEmphasis: 'adoptoi kyltin',
            pageTitle: (name) => `${name} adoptoi kyltin`,
            title: (name) => `${name} adoptoi kyltin`,
        },
        sign: {
            figureLabel: 'Havainnekuva vaalikyltistä, jonka pyöreässä tarrassa on nimesi',
            finePrint: 'Havainnekuva. Lopullinen kyltti voi poiketa kuvasta.',
            ghostName: 'Sinun nimesi',
            zoomHint: 'Vie hiiri kyltin päälle tai napauta sitä, niin näet sen lähempää.',
        },
        thanks: {
            almost: (euros) => `Melkein valmis: lahjoita ${euros} € MobilePayllä`,
            companyInvoice:
                'Lähetämme laskun antamaasi laskutusosoitteeseen. Laskussa ei ole arvonlisäveroa, koska kyse on lahjoituksesta.',
            continue: 'Jatka',
            donated: 'Lahjoitin',
            fallback: {
                lead: 'Eikö sinulla ole MobilePayta? Tee tilisiirto:',
                message: (ref) => `Viesti: ${ref}, niin yhdistämme lahjoituksen kylttiisi.`,
                recipient: 'Saaja',
            },
            invalid: 'Linkistä puuttuu tietoja.',
            invalidLink: 'Palaa adoptoimaan kyltti',
            missingName: 'Kirjoita nimi uudelleen, niin näet kylttisi.',
            next: 'Tarkistamme lahjoituksen ja lähetämme vahvistuksen sähköpostiisi.',
            online: {
                checking: 'Tarkistamme lahjoitustasi MobilePaystä…',
                donate: (euros) => `Lahjoita ${euros} € MobilePayllä`,
                failed: 'Lahjoitus jäi kesken, eikä tililtäsi veloitettu mitään. Voit yrittää uudelleen.',
                slow: 'Emme ole vielä saaneet vahvistusta MobilePaystä. Jos hyväksyit lahjoituksen, näet sen MobilePay-sovelluksessasi. Lähetämme vahvistuksen sähköpostiisi, kun olemme tarkistaneet sen.',
                unavailable: 'MobilePay ei vastaa juuri nyt. Lahjoita numerolla 46492 alla.',
            },
            share: {
                copyImage: 'Kopioi kuva',
                copyText: 'Kopioi teksti',
                cta: 'Adoptoi sinäkin: lavanti.fi/adoptoi',
                download: 'Lataa kuva',
                headline: (n) =>
                    n > 1 ? `Adoptoin ${n} Lauri Lavannin vaalikylttiä` : 'Adoptoin Lauri Lavannin vaalikyltin',
                imageAlt: (name, n) =>
                    n > 1
                        ? `Jakokuva: ${name} adoptoi ${n} Lauri Lavannin vaalikylttiä`
                        : `Jakokuva: ${name} adoptoi Lauri Lavannin vaalikyltin`,
                inApp: 'Avaa sivu selaimessa, niin voit tallentaa kuvan.',
                text: (n) =>
                    `${n > 1 ? `Adoptoin ${n} Lauri Lavannin vaalikylttiä, ja keväällä ne seisovat tienvarsilla nimeni kanssa.` : 'Adoptoin Lauri Lavannin vaalikyltin, ja keväällä se seisoo tienvarressa nimeni kanssa.'} Tuen Lauria, koska Suomen tärkeimpien digipalvelujen ei pidä olla yhden ulkomaisen päätöksen varassa. Lauri on johtava ohjelmistokehittäjä ja Vihreiden eduskuntavaaliehdokas Uudellamaalla. Adoptoi sinäkin: lavanti.fi/adoptoi`,
                unnamed: {
                    headline: 'Tuin Lauri Lavannin vaalikylttejä',
                    imageAlt: 'Jakokuva: Tuin Lauri Lavannin vaalikylttejä',
                    text: 'Tuin Lauri Lavannin vaalikylttejä, koska Suomen tärkeimpien digipalvelujen ei pidä olla yhden ulkomaisen päätöksen varassa. Lauri on johtava ohjelmistokehittäjä ja Vihreiden eduskuntavaaliehdokas Uudellamaalla. Adoptoi sinäkin: lavanti.fi/adoptoi',
                },
            },
        },
        wall: {
            adoptersHeading: 'Adoptoijat',
            count: (n) => `Jo ${n} ${n === 1 ? 'kyltti' : 'kylttiä'} on adoptoitu.`,
            messagesHeading: 'Miksi adoptoin?',
            municipalities: 'Toivotut kunnat:',
            other: 'muut kunnat',
        },
    },
    sv: {
        base: '/sv/adoptera/',
        euros: fiEuros,
        form: {
            association: {
                href: '/sv/riksdagsvalet/valfinansiering/',
                link: 'Läs hur min kampanj finansieras.',
                text: 'Digitaalisen itsenäisyyden puolesta ry är min stödförening, som ordnar valinsamlingen och betalar skyltarna.',
            },
            billingAddress: 'Faktureringsadress (e-post eller e-fakturaadress)',
            businessId: 'FO-nummer',
            chip: (n, euros) => `${n} ${n === 1 ? 'skylt' : 'skyltar'} · ${euros} €`,
            chipPerSign: (euros) => `${formatEuros(euros, 'sv-FI')} €/skylt`,
            chipsLegend: 'Hur många skyltar adopterar du?',
            companyDeclaration:
                'Företaget är finländskt och är inte ett offentligt samfund eller under bestämmande inflytande av staten, en kommun eller ett välfärdsområde.',
            companyHint: 'Öppnar fält för företagets namn, FO-nummer och faktureringsadress',
            companyName: 'Företagets namn',
            companySummary: 'Jag ger gåvan som företag',
            consentPage: (path) =>
                `Jag vill ha en egen sida på adressen lavanti.fi${path}. Sidan är offentlig, och ditt namn och ditt meddelande finns kvar i webbplatsens offentliga ändringshistorik även om sidan tas bort. Du kan när som helst be att sidan tas bort.`,
            consentPerson: 'Namnet är mitt eget namn. Jag är myndig.',
            consentPersonCompany:
                'Namnet är mitt eget namn eller namnet på ett företag som jag får företräda. Jag är myndig.',
            consentPrint: (n) =>
                n > 1
                    ? 'Jag ger tillstånd att skriva mitt namn på Lauri Lavantis valskyltar. Jag vet att mitt namn på skyltarna visar att jag stöder hans kandidatur.'
                    : 'Jag ger tillstånd att skriva mitt namn på Lauri Lavantis valskylt. Jag vet att mitt namn på skylten visar att jag stöder hans kandidatur.',
            consentPublic: 'Mitt namn får synas i listan över skyltfaddrar på den här sidan.',
            cta: (n) => (n > 1 ? `Adoptera ${n} skyltar` : 'Adoptera en skylt'),
            email: 'E-post',
            emailHint:
                'Vi skickar en bekräftelse, hör av oss om vi har frågor om namnet och berättar när skyltarna står på plats.',
            errors: {
                billing_address: 'Kontrollera faktureringsadressen.',
                business_id: 'Kontrollera FO-numret.',
                company_name: 'Kontrollera företagets namn.',
                consent_company: 'Bekräfta försäkran om företaget.',
                consent_print: 'Ge tillstånd att skriva namnet på skylten och bekräfta att det är ditt eget namn.',
                email: 'Kontrollera e-postadressen.',
                lomake: 'Det gick inte att skicka formuläret. Försök igen.',
                message: 'Meddelandet får vara högst 140 tecken.',
                municipality: 'Välj en kommun eller "Ingen önskan".',
                palvelu:
                    'Det går inte att adoptera en skylt just nu. Försök igen om en stund eller skicka e-post till lauri@lavanti.fi.',
                quantity: 'Välj ett skyltpaket.',
                sign_name:
                    'Kontrollera namnet: 2 till 24 bokstäver, mellanslag, bindestreck, apostrofer eller punkter. Siffror och "&" bara i ett företagsnamn.',
                suljettu: 'Det går inte längre att adoptera en valskylt.',
                varmistus: 'Kontrollen misslyckades. Försök igen.',
            },
            liveCount: (n) => `Redan ${n} ${n === 1 ? 'skylt har' : 'skyltar har'} adopterats.`,
            liveNames: (names) => `Senast adopterade: ${names}.`,
            message: {
                hint: 'Högst 140 tecken. Meddelandet syns på sidan först när vi har granskat det, och bara om du gav tillstånd att visa ditt namn.',
                label: 'Varför adopterar jag? (frivilligt)',
            },
            municipality: 'I vilken kommun vill du att din skylt ska stå?',
            municipalityHint: 'Vi tar hänsyn till din önskan, men vi kan inte lova en plats.',
            municipalityOptions: svMunicipalities,
            nameCounter: (used, max) => `${used}/${max}`,
            nameLabel: 'Namn på skylten',
            nextStep: (euros) => `Härnäst ger du ${euros} € med MobilePay.`,
            nextStepCompany: (euros) =>
                `Härnäst skickar vi en faktura på ${euros} € till den faktureringsadress du angav.`,
            nextStepCompanyFallback: (euros) =>
                `Din gåva är ${euros} €. Om du har angett ett företagsnamn skickar vi en faktura till din faktureringsadress. Annars ger du gåvan med MobilePay.`,
            price: '30 € = en skylt med ditt namn',
            privacyHref: '/sv/dataskydd/',
            privacyLink: 'Läs integritetspolicyn.',
            requiredNote: 'Fält märkta med asterisk (*) är obligatoriska.',
            revokeNote:
                'Du kan när som helst återkalla ditt tillstånd genom att svara på vårt bekräftelsemejl eller skriva till lauri@lavanti.fi. Om du återkallar tillståndet att använda ditt namn täcker vi namnet på skylten och tar bort det från webbplatsen.',
            sending: 'Skickar…',
            submitHint: 'Fyll i namn och e-post och kryssa i tillståndet för att skicka.',
            submitHintUnnamed: 'Fyll i e-post för att skicka.',
            total: (euros) => `Din gåva: ${euros} €`,
            unnamed: {
                hint: 'Du kan också stödja skyltar utan att ditt namn kommer på dem.',
                label: 'Jag vill inte ha mitt namn på skylten',
            },
        },
        join: { href: '/sv/bli-med/', label: 'lavanti.fi/sv/bli-med', lead: 'Bli med:' },
        mail: ({ company, name, quantity, ref }) => ({
            body: [
                'Hej,',
                '',
                name === null
                    ? `tack för att du stöder ${quantity > 1 ? `${quantity} av mina skyltar längs vägen` : 'min skylt längs vägen'}! Vi har tagit emot din gåva (${ref}). Som du önskade kommer ditt namn inte på ${quantity > 1 ? 'skyltarna' : 'skylten'}.`
                    : `tack för att du adopterade ${quantity > 1 ? `${quantity} av mina skyltar längs vägen` : 'min skylt längs vägen'}! Vi har tagit emot din gåva (${ref}), och ${company ? 'namnet' : 'ditt namn'} "${name}" kommer på ${quantity > 1 ? 'varje skylt' : 'skylten'}.`,
                '',
                company ? 'Fakturan kommer till den faktureringsadress du angav.' : '',
                'Nu hjälper du till att föra digital självständighet till riksdagen. Skyltarna sätts upp i Nyland i vår före valet, och vi hör av oss när de står på plats.',
                '',
                name === null
                    ? ''
                    : 'Du kan när som helst återkalla tillståndet att använda namnet genom att svara på det här meddelandet. Då täcker vi namnet på skylten och tar bort det från webbplatsen.',
                '',
                'Varma hälsningar',
            ]
                .filter((line, i, all) => line !== '' || all[i - 1] !== '')
                .join('\n'),
            subject:
                name === null
                    ? 'Tack för att du stöder skyltarna'
                    : quantity > 1
                      ? 'Grattis till dina nya adoptivskyltar'
                      : 'Grattis till din nya adoptivskylt',
        }),
        mobilePay: {
            copied: 'Kopierat',
            copyNumber: 'Kopiera numret',
            copyRef: 'Kopiera meddelandet',
            donate: (euros) => `Ge ${euros} euro med MobilePay till nummer 46492.`,
            open: 'Öppna MobilePay',
            paymentDescription: 'Gåva till valinsamlingen (Adoptera en skylt)',
            qrAlt: 'MobilePay-QR-kod till nummer 46492',
            refNote: (ref) => `Skriv ${ref} som meddelande, så hittar vi din gåva.`,
        },
        personal: {
            cta: 'Adoptera du också en skylt',
            description: (name) =>
                `${name} adopterade en av Lauri Lavantis valskyltar. Lauri vill föra kunnande till riksdagen så att Finlands viktigaste digitala tjänster inte ska hänga på ett enda beslut utomlands.`,
            ogEmphasis: 'adopterade en skylt',
            pageTitle: (name) => `${name} adopterade en skylt`,
            title: (name) => `${name} adopterade en skylt`,
        },
        sign: {
            figureLabel: 'Illustration av valskylten med ditt namn på en rund dekal',
            finePrint: 'Illustration. Den slutliga skylten kan avvika från bilden.',
            ghostName: 'Ditt namn',
            zoomHint: 'För musen över skylten eller tryck på den för att se den närmare.',
        },
        thanks: {
            almost: (euros) => `Nästan klart: ge ${euros} € med MobilePay`,
            companyInvoice:
                'Vi skickar en faktura till den faktureringsadress du angav. Fakturan har ingen moms eftersom det är en gåva.',
            continue: 'Fortsätt',
            donated: 'Jag gav en gåva',
            fallback: {
                lead: 'Har du inte MobilePay? Gör en banköverföring:',
                message: (ref) => `Meddelande: ${ref}, så kopplar vi gåvan till din skylt.`,
                recipient: 'Mottagare',
            },
            invalid: 'Länken saknar uppgifter.',
            invalidLink: 'Gå tillbaka och adoptera en skylt',
            missingName: 'Skriv namnet igen, så ser du din skylt.',
            next: 'Vi kontrollerar gåvan och skickar en bekräftelse till din e-post.',
            online: {
                checking: 'Vi kontrollerar din gåva hos MobilePay…',
                donate: (euros) => `Ge ${euros} € med MobilePay`,
                failed: 'Gåvan blev inte klar, och inget drogs från ditt konto. Du kan försöka igen.',
                slow: 'Vi har inte fått någon bekräftelse från MobilePay ännu. Om du godkände gåvan ser du den i din MobilePay-app. Vi skickar en bekräftelse per e-post när vi har kontrollerat den.',
                unavailable: 'MobilePay svarar inte just nu. Använd numret 46492 nedan.',
            },
            share: {
                copyImage: 'Kopiera bilden',
                copyText: 'Kopiera texten',
                cta: 'Adoptera du också: lavanti.fi/sv/adoptera',
                download: 'Ladda ner bilden',
                headline: (n) =>
                    n > 1
                        ? `Jag adopterade ${n} av Lauri Lavantis valskyltar`
                        : 'Jag adopterade en av Lauri Lavantis valskyltar',
                imageAlt: (name, n) =>
                    n > 1
                        ? `Delningsbild: ${name} adopterade ${n} av Lauri Lavantis valskyltar`
                        : `Delningsbild: ${name} adopterade en av Lauri Lavantis valskyltar`,
                inApp: 'Öppna sidan i webbläsaren, så kan du spara bilden.',
                text: (n) =>
                    `${n > 1 ? `Jag adopterade ${n} av Lauri Lavantis valskyltar, och i vår står de vid vägkanterna med mitt namn på.` : 'Jag adopterade en av Lauri Lavantis valskyltar, och i vår står den vid vägkanten med mitt namn på.'} Jag stöder Lauri eftersom Finlands viktigaste digitala tjänster inte får hänga på ett enda beslut utomlands. Lauri är ledande programutvecklare och De Grönas riksdagskandidat i Nyland. Adoptera du också: lavanti.fi/sv/adoptera`,
                unnamed: {
                    headline: 'Jag stödde Lauri Lavantis valskyltar',
                    imageAlt: 'Delningsbild: Jag stödde Lauri Lavantis valskyltar',
                    text: 'Jag stödde Lauri Lavantis valskyltar eftersom Finlands viktigaste digitala tjänster inte får hänga på ett enda beslut utomlands. Lauri är ledande programutvecklare och De Grönas riksdagskandidat i Nyland. Adoptera du också: lavanti.fi/sv/adoptera',
                },
            },
        },
        wall: {
            adoptersHeading: 'Skyltfaddrar',
            count: (n) => `Redan ${n} ${n === 1 ? 'skylt har' : 'skyltar har'} adopterats.`,
            messagesHeading: 'Varför jag adopterade',
            municipalities: 'Önskade kommuner:',
            other: 'övriga kommuner',
        },
    },
}
