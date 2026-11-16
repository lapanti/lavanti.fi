import sharp from 'sharp'
import { describe, expect, it } from 'vitest'

import { renderOgCard } from './render'

// WhatsApp drops link-preview images above ~300 KB; keep real margin under it.
const MAX_BYTES = 200 * 1024

const inspect = async (bytes: Uint8Array) => {
    const { format, height, width } = await sharp(bytes).metadata()

    return { bytes: bytes.length, format, height, width }
}

const CARD = { format: 'jpeg', height: 630, width: 1200 }

describe('renderOgCard', () => {
    it('renders a 1200×630 JPEG for a card with an emphasised word', async () => {
        const card = await inspect(
            await renderOgCard({ emphasis: 'eduskuntaan', id: 'fi__about', lang: 'fi', title: 'Osaamista' })
        )

        expect(card).toMatchObject(CARD)
        expect(card.bytes).toBeLessThan(MAX_BYTES)
    })

    it('renders a front-page card with the emphasis on its own line', async () => {
        const card = await inspect(
            await renderOgCard({
                breakBeforeEmphasis: true,
                emphasis: 'omilla ehdoillamme',
                id: 'fi',
                lang: 'fi',
                title: 'Teknologiaa',
            })
        )

        expect(card).toMatchObject(CARD)
        expect(card.bytes).toBeLessThan(MAX_BYTES)
    })

    it('renders a card without an emphasis word (e.g. a category page)', async () => {
        const card = await inspect(await renderOgCard({ id: 'fi__category__economy', lang: 'fi', title: 'Talous' }))

        expect(card).toMatchObject(CARD)
        expect(card.bytes).toBeLessThan(MAX_BYTES)
    })

    it('renders a card with a per-page portrait photo', async () => {
        // portrait-portailla.jpg is the largest portrait asset, so the worst case for size.
        const card = await inspect(
            await renderOgCard({
                id: 'fi__contact',
                lang: 'fi',
                photo: 'portrait-portailla.jpg',
                title: 'Ota yhteyttä',
            })
        )

        expect(card).toMatchObject(CARD)
        expect(card.bytes).toBeLessThan(MAX_BYTES)
    })

    it('renders a personal adoption card with the sign and the name in its sticker', async () => {
        const bytes = await renderOgCard({
            emphasis: 'adoptoi kyltin',
            id: 'fi__adoptoi__anna',
            lang: 'fi',
            sign: {
                name: 'Anna-Liisa Väisänen-Ødeg',
                payer: ['Mainoksen maksaja:', 'Digitaalisen itsenäisyyden puolesta ry'],
                sticker: ['Tämän kyltin', 'adoptoi'],
            },
            title: 'Anna-Liisa Väisänen-Ødeg',
        })
        expect(await inspect(bytes)).toMatchObject(CARD)
        expect(bytes.length).toBeLessThan(MAX_BYTES)
        // Inside the sticker (centre 632, 148, r 118 on the 1410 × 2000 sign), left of its text: white.
        const s = 630 / 2000
        const x = Math.round((468 - 1410 * s) / 2 + (632 - 95) * s)
        const { data } = await sharp(bytes)
            .extract({ height: 1, left: x, top: Math.round((148 - 15) * s), width: 1 })
            .raw()
            .toBuffer({ resolveWithObject: true })
        expect(Math.min(...data)).toBeGreaterThan(200)
    })
})
