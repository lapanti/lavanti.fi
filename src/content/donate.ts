/**
 * Copy for the donation page behind /lahjoita (spec: .agents/specs/donate/spec.md). The page's
 * hero and SEO text live in the three MDX pages; this file holds what the amount picker, the
 * MobilePay states and the payment itself say.
 */
import type { Lang } from './nav'

export interface DonateCopy {
    amounts: {
        /** Group label for the preset buttons and the own-amount field. */
        legend: string
        own: string
        /** Shown when the own amount is not whole euros from 10 to 1000. */
        invalid: string
    }
    /** Under the amounts: where a donation over the maximum goes. */
    larger: string
    lead: (association: string) => string
    /** The 6000 € cap and the 2000 € disclosure threshold. Amounts in the copy use no-break spaces. */
    limits: string
    /** Why MobilePay asks to share the donor's name. */
    nameNote: string
    /** The button; `euros` is a number, or "%s" for the page script to fill in. */
    pay: (euros: number | string) => string
    /** The disabled button while the own amount is invalid. */
    payNoAmount: string
    /** Shown in the MobilePay app; 3–100 characters. */
    paymentDescription: string
    states: {
        checking: string
        failed: string
        slow: string
        unavailable: string
    }
    thanks: { heading: string; text: string }
}

export const donateContent: Record<Lang, DonateCopy> = {
    en: {
        amounts: {
            invalid: 'Enter a whole amount in euros from 10 to 1,000.',
            legend: 'Amount',
            own: 'Other amount (€10–1,000)',
        },
        larger: 'To give more than €1,000, use a bank transfer below.',
        lead: (association) =>
            `Your donation goes to the election fundraiser of my support association, ${association}. Choose an amount and MobilePay opens with it filled in.`,
        limits: 'I can accept at most €6,000 from one donor, counting every way of donating together. If your donations come to €2,000 or more in total, your name is listed in my election funding disclosure.',
        nameNote: 'MobilePay asks whether you share your name with us. The law requires me to know who donated.',
        pay: (euros) => `Donate €${euros} with MobilePay`,
        payNoAmount: 'Donate with MobilePay',
        paymentDescription: 'Donation to the election fundraiser',
        states: {
            checking: 'Checking your donation with MobilePay…',
            failed: 'The donation was not completed, and nothing was taken from your account. You can try again.',
            slow: 'We have not heard back from MobilePay yet. If you approved the donation, you can see it in your MobilePay app, so there is no need to donate again.',
            unavailable: 'MobilePay is not responding right now. You can donate in one of the ways below.',
        },
        thanks: {
            heading: 'Thank you for your donation!',
            text: 'Your donation has arrived. It goes straight into the campaign: ads, signs and events across Uusimaa.',
        },
    },
    fi: {
        amounts: {
            invalid: 'Kirjoita summa kokonaisina euroina väliltä 10–1 000.',
            legend: 'Summa',
            own: 'Muu summa (10–1 000 €)',
        },
        larger: 'Yli 1 000 euron lahjoituksen voit tehdä tilisiirrolla alla.',
        lead: (association) =>
            `Lahjoitus menee tukiyhdistykseni ${association}:n vaalikeräykseen. Valitse summa, niin MobilePay avautuu summa valmiiksi täytettynä.`,
        limits: 'Samalta lahjoittajalta voin ottaa vastaan enintään 6 000 euroa, kun kaikki lahjoitustavat lasketaan yhteen. Jos lahjoituksesi ovat yhteensä vähintään 2 000 euroa, nimesi ilmoitetaan vaalirahoitusilmoituksessa.',
        nameNote: 'MobilePay kysyy, jaatko nimesi meille. Laki edellyttää, että tiedän, kuka lahjoitti.',
        pay: (euros) => `Lahjoita ${euros} € MobilePayllä`,
        payNoAmount: 'Lahjoita MobilePayllä',
        paymentDescription: 'Lahjoitus vaalikeräykseen',
        states: {
            checking: 'Tarkistamme lahjoitustasi MobilePaystä…',
            failed: 'Lahjoitus jäi kesken, eikä tililtäsi veloitettu mitään. Voit yrittää uudelleen.',
            slow: 'Emme ole vielä saaneet vahvistusta MobilePaystä. Jos hyväksyit lahjoituksen, näet sen MobilePay-sovelluksessasi, joten sitä ei tarvitse tehdä uudelleen.',
            unavailable: 'MobilePay ei vastaa juuri nyt. Voit lahjoittaa jollakin alla olevista tavoista.',
        },
        thanks: {
            heading: 'Kiitos lahjoituksestasi!',
            text: 'Lahjoituksesi on perillä. Se menee suoraan kampanjaan: mainoksiin, kyltteihin ja tapahtumiin eri puolilla Uuttamaata.',
        },
    },
    sv: {
        amounts: {
            invalid: 'Skriv ett belopp i hela euro från 10 till 1 000.',
            legend: 'Belopp',
            own: 'Annat belopp (10–1 000 €)',
        },
        larger: 'Vill du ge mer än 1 000 euro kan du göra en banköverföring nedan.',
        lead: (association) =>
            `Gåvan går till valinsamlingen hos min stödförening ${association}. Välj ett belopp så öppnas MobilePay med beloppet ifyllt.`,
        limits: 'Jag kan ta emot högst 6 000 euro av samma givare, när alla sätt att ge räknas ihop. Om dina gåvor sammanlagt uppgår till minst 2 000 euro, anges ditt namn i min valfinansieringsredovisning.',
        nameNote: 'MobilePay frågar om du delar ditt namn med oss. Lagen kräver att jag vet vem som har gett.',
        pay: (euros) => `Ge ${euros} € med MobilePay`,
        payNoAmount: 'Ge med MobilePay',
        paymentDescription: 'Gåva till valinsamlingen',
        states: {
            checking: 'Vi kontrollerar din gåva hos MobilePay…',
            failed: 'Gåvan blev inte klar, och inget drogs från ditt konto. Du kan försöka igen.',
            slow: 'Vi har inte fått någon bekräftelse från MobilePay ännu. Om du godkände gåvan ser du den i din MobilePay-app, så du behöver inte ge igen.',
            unavailable: 'MobilePay svarar inte just nu. Du kan ge på något av sätten nedan.',
        },
        thanks: {
            heading: 'Tack för din gåva!',
            text: 'Din gåva har kommit fram. Den går direkt till kampanjen: annonser, skyltar och evenemang runt om i Nyland.',
        },
    },
}
