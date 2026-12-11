import { describe, expect, it } from 'vitest'

import {
    type CanvasLike,
    drawShareImage,
    drawSign,
    fitFontSize,
    SHARE_PAD,
    SHARE_SIZE,
    shareLayout,
    SIGN,
    SIGN_COLORS,
    type SignDrawing,
    SKEW,
    STRIPE_RUN,
    WORDMARK,
    wrapText,
} from './adoptionShareImage'
import { BODY_FONT, estimateWidth, LENS, lensCentre, STICKER, STICKER_SPOT } from './signSticker'
import { colors } from './styles'

interface Call {
    args: unknown[]
    fill?: unknown
    font?: string
    op: string
}

/** Records every call; text is 0.5 em per character at the current font size. */
const recorder = () => {
    const calls: Call[] = []
    const ctx = {
        fillStyle: '' as CanvasLike['fillStyle'],
        font: '10px x',
        textAlign: 'left' as CanvasTextAlign,
        textBaseline: 'alphabetic' as CanvasTextBaseline,
    } as CanvasLike
    const record =
        (op: string) =>
        (...args: unknown[]) =>
            void calls.push({ args, fill: ctx.fillStyle, font: ctx.font, op })
    Object.assign(ctx, {
        arc: record('arc'),
        beginPath: record('beginPath'),
        clip: record('clip'),
        drawImage: record('drawImage'),
        fill: record('fill'),
        fillRect: record('fillRect'),
        fillText: record('fillText'),
        measureText: (text: string) => ({ width: text.length * 0.5 * Number(/(\d+)px/.exec(ctx.font)?.[1] ?? 10) }),
        rect: record('rect'),
        restore: record('restore'),
        rotate: record('rotate'),
        save: record('save'),
        transform: record('transform'),
        translate: record('translate'),
    })

    return { calls, ctx }
}

const sign: SignDrawing = {
    ghost: 'Sinun nimesi',
    name: 'Sjoerd',
    payer: 'Mainoksen maksaja: Digitaalisen itsenäisyyden puolesta ry',
    photo: null,
    signLogo: null,
    text: { firstName: 'Lauri', lastName: 'Lavanti', sticker: 'Tämän kyltin adoptoi' },
}

const texts = (calls: Call[]) => calls.filter((c) => c.op === 'fillText')

/** The sticker label is drawn one glyph at a time; this is every other text call, in order. */
const words = (calls: Call[]) => texts(calls).filter((c) => String(c.args[0]).length > 1)

describe('wrapText', () => {
    it('wraps greedily and keeps a long word on its own line', () => {
        const { ctx } = recorder()
        ctx.font = '20px x'
        expect(wrapText(ctx, 'aa bb cc dd', 60)).toEqual(['aa bb', 'cc dd'])
        expect(wrapText(ctx, 'abcdefghijkl x', 60)).toEqual(['abcdefghijkl', 'x'])
        expect(wrapText(ctx, '  ', 60)).toEqual([])
    })
})

describe('fitFontSize', () => {
    it('shrinks until the text fits, never below the minimum', () => {
        const { ctx } = recorder()
        const font = (s: number) => `${s}px x`
        expect(fitFontSize(ctx, 'abcd', font, 100, 46, 24)).toBe(46)
        expect(fitFontSize(ctx, 'a'.repeat(8), font, 100, 46, 24)).toBe(24)
        expect(fitFontSize(ctx, 'a'.repeat(7), font, 100, 46, 24)).toBe(28)
        expect(fitFontSize(ctx, 'a'.repeat(50), font, 100, 46, 24)).toBe(24)
        expect(ctx.font).toBe('24px x')
    })
})

describe('shareLayout', () => {
    it('keeps the sign inside the padding and above the call to action', () => {
        const { height, width } = SHARE_SIZE
        const l = shareLayout(2)
        expect(l.sign.x).toBeGreaterThanOrEqual(SHARE_PAD - 0.001)
        expect(l.sign.x + SIGN.width * l.sign.scale).toBeLessThanOrEqual(width - SHARE_PAD + 0.001)
        expect(l.sign.y).toBeGreaterThan(l.headline.y + 2 * l.headline.lineHeight)
        expect(l.sign.y + SIGN.height * l.sign.scale).toBeLessThan(l.cta.y - l.cta.size)
        expect(l.stripe.y + STRIPE_RUN.length * l.stripe.band).toBe(height)
    })
})

describe('SIGN', () => {
    const runBottom = SIGN.stripes.top + SIGN.stripes.band * STRIPE_RUN.length
    const capTop = (t: { size: number; y: number }) => t.y - 0.81 * t.size

    it('leaves one band of ground between the stripe run and LAURI', () => {
        expect(capTop(SIGN.firstName) - runBottom).toBeCloseTo(SIGN.stripes.band, 0)
    })

    it('puts the sticker in the foot row, below LAVANTI and clear of the payer line and the logo', () => {
        const { cx, cy, scale } = STICKER_SPOT
        const r = STICKER.r * scale
        // LAVANTI's baseline in level units at the sticker's left edge (it rises to the right).
        expect(cy - r).toBeGreaterThan(SIGN.lastName.y - SKEW * (cx - r))
        expect(cx + r).toBeLessThan(SIGN.logo.x)
        expect(cy + r).toBeLessThan(SIGN.height)
        // The longest payer line (Swedish) ends left of the sticker, even at estimateWidth's over-estimate.
        const sv = 'Annonsens betalare: Digitaalisen itsenäisyyden puolesta ry'
        for (const payer of [sign.payer, sv]) {
            const end = SIGN.payer.x + estimateWidth(payer, `400 ${SIGN.payer.size}px "${BODY_FONT}"`)
            expect(end).toBeLessThan(cx - r)
        }
    })

    it('keeps the lens on the sign with the whole sticker inside it', () => {
        const c = lensCentre(STICKER_SPOT.cx, STICKER_SPOT.cy, SIGN)
        expect(c.y + LENS.r + LENS.ring / 2).toBeLessThanOrEqual(SIGN.height)
        // The lens shows the point it looks at in its centre, LENS.zoom times larger.
        expect(STICKER.r * STICKER_SPOT.scale * LENS.zoom).toBeLessThan(LENS.r - LENS.ring / 2)
    })

    it('covers the whole photo area with the photo', () => {
        const { size, x, y } = SIGN.photo
        expect(x).toBeLessThanOrEqual(0)
        expect(y).toBeLessThanOrEqual(0)
        expect(x + size).toBeGreaterThanOrEqual(SIGN.width)
        expect(y + size).toBeGreaterThanOrEqual(SIGN.stripes.top)
    })

    it('keeps the foot row on the sign', () => {
        expect(SIGN.payer.y).toBeLessThan(SIGN.height)
        expect(SIGN.logo.x + SIGN.logo.width).toBeLessThanOrEqual(SIGN.width)
        expect(SIGN.logo.y + SIGN.logo.height).toBeLessThan(SIGN.height)
        // LAVANTI's lowest point (its left foot) stays above the foot row.
        expect(SIGN.lastName.y).toBeLessThan(SIGN.logo.y)
    })
})

describe('drawSign', () => {
    it('draws the name, the payer, then the curved label and the name in the sticker', () => {
        const { calls, ctx } = recorder()
        drawSign(ctx, 10, 20, 0.5, sign)
        // The sign, then the lens's magnified copy of it.
        const art = ['LAURI', 'LAVANTI', sign.payer, 'Sjoerd']
        expect(words(calls).map((c) => c.args[0])).toEqual([...art, ...art])
        const glyphs = texts(calls).filter((c) => String(c.args[0]).length === 1)
        expect(glyphs.map((c) => c.args[0]).join('')).toBe(sign.text.sticker.repeat(2))
        for (const g of glyphs) expect(g.args.slice(1)).toEqual([0, -STICKER.label.r])
        expect(calls[0].op).toBe('save')
        expect(calls.at(-1)?.op).toBe('restore')
        expect(calls.some((c) => c.op === 'clip')).toBe(true)
        const arc = calls.find((c) => c.op === 'arc')
        expect(arc?.args.slice(0, 3)).toEqual([STICKER.cx, STICKER.cy, STICKER.r])
        expect(arc?.fill).toBe(SIGN_COLORS.sticker)
        const name = words(calls)[3]
        expect(name.args.slice(1)).toEqual([STICKER.cx, STICKER.cy + STICKER.nameOne.y])
        expect(name.fill).toBe(SIGN_COLORS.name)
    })

    it('draws the sticker small at its spot in the foot row', () => {
        const { calls, ctx } = recorder()
        drawSign(ctx, 0, 0, 1, sign)
        const at = calls.findIndex((c) => c.op === 'arc')
        expect(calls.slice(at - 4, at - 2).map((c) => [c.op, ...c.args])).toEqual([
            ['translate', STICKER_SPOT.cx, STICKER_SPOT.cy],
            ['transform', STICKER_SPOT.scale, 0, 0, STICKER_SPOT.scale, 0, 0],
        ])
    })

    it('rests the lens on the sticker: a white ring, and the sign LENS.zoom times larger inside it', () => {
        const { calls, ctx } = recorder()
        drawSign(ctx, 0, 0, 1, sign)
        const c = lensCentre(STICKER_SPOT.cx, STICKER_SPOT.cy, SIGN)
        const lensArcs = calls.filter((a) => a.op === 'arc' && a.args[0] === c.x && a.args[1] === c.y)
        expect(lensArcs.map((a) => a.args[2])).toEqual([LENS.r + LENS.ring / 2, LENS.r - LENS.ring / 2])
        expect(lensArcs[0].fill).toBe(SIGN_COLORS.lens)
        const zoom = calls.find((a) => a.op === 'transform' && a.args[0] === LENS.zoom)
        expect(zoom).toBeDefined()
        expect(calls.filter((a) => a.op === 'clip')).toHaveLength(2)
    })

    it('draws the ghost text when the name is empty', () => {
        const { calls, ctx } = recorder()
        drawSign(ctx, 0, 0, 1, { ...sign, name: '  ' })
        const all = words(calls)
        const ghost = all.slice(3, all.length / 2)
        expect(ghost.map((c) => c.args[0]).join(' ')).toBe('Sinun nimesi')
        for (const c of ghost) expect(c.fill).toBe(SIGN_COLORS.ghost)
    })

    it('sets LAVANTI at its print width', () => {
        const { calls, ctx } = recorder()
        drawSign(ctx, 0, 0, 1, sign)
        const lastName = words(calls)[1]
        expect(lastName.args).toEqual(['LAVANTI', SIGN.lastName.x, SIGN.lastName.y, SIGN.lastName.width])
    })

    it('draws the stripe run blue against the photo, green at the edge', () => {
        const { calls, ctx } = recorder()
        drawSign(ctx, 0, 0, 1, sign)
        const { band, top } = SIGN.stripes
        const stripes = calls.filter((c) => c.op === 'fillRect' && c.args[3] === band)
        expect(stripes.map((c) => c.fill)).toEqual([...STRIPE_RUN, ...STRIPE_RUN])
        expect(stripes.slice(0, 5).map((c) => c.args[1])).toEqual(STRIPE_RUN.map((_, i) => top + i * band))
    })

    it('draws no sticker for a donation without a name', () => {
        const { calls, ctx } = recorder()
        drawSign(ctx, 0, 0, 1, { ...sign, name: null })
        expect(calls.some((c) => c.op === 'arc')).toBe(false)
        expect(texts(calls).map((c) => c.args[0])).toEqual(['LAURI', 'LAVANTI', sign.payer])
    })

    it('draws the photo and the logo at their places', () => {
        const { calls, ctx } = recorder()
        const photo = { height: 1680, width: 1680 } as unknown as SignDrawing['photo']
        const signLogo = { height: 410, width: 1312 } as unknown as SignDrawing['signLogo']
        drawSign(ctx, 0, 0, 1, { ...sign, photo, signLogo })
        const [p, l] = calls.filter((c) => c.op === 'drawImage')
        const { size, x, y } = SIGN.photo
        expect(p.args.slice(1)).toEqual([x, y, size, size])
        expect(l.args.slice(1)).toEqual([SIGN.logo.x, SIGN.logo.y, SIGN.logo.width, SIGN.logo.height])
    })
})

describe('drawShareImage', () => {
    it('draws the chrome, headline, sign, call to action and one stripe run', () => {
        const { calls, ctx } = recorder()
        drawShareImage(ctx, {
            ...sign,
            cta: 'Adoptoi sinäkin: lavanti.fi/adoptoi',
            headline: 'Adoptoin Lauri Lavannin vaalikyltin',
        })
        expect(calls[0]).toMatchObject({ args: [0, 0, 1080, 1440], fill: '#163E35', op: 'fillRect' })
        const all = texts(calls).map((c) => c.args[0])
        expect(all).toContain('Adoptoi sinäkin: lavanti.fi/adoptoi')
        expect(all.join(' ')).toContain('Adoptoin Lauri')
        const stripes = calls.slice(-STRIPE_RUN.length)
        expect(stripes.map((c) => c.fill)).toEqual(STRIPE_RUN)
        expect(stripes.at(-1)?.fill).toBe(colors.darkGreen)
        // The only party logo is the one on the sign.
        expect(calls.some((c) => c.op === 'drawImage')).toBe(false)
    })

    it('draws the name mark as NameLogo sets it: rotated, skewed, LAURI over LAVANTI', () => {
        const { calls, ctx } = recorder()
        const layout = drawShareImage(ctx, { ...sign, cta: 'x', headline: 'y' })
        const [first, last] = texts(calls).slice(0, 2)
        expect([first.args[0], last.args[0]]).toEqual(['LAURI', 'LAVANTI'])
        const size = (c: Call) => Number(/(\d+(?:\.\d+)?)px/.exec(c.font ?? '')?.[1])
        expect(size(first) / size(last)).toBeCloseTo(WORDMARK.firstRatio)
        expect(size(first) + size(last)).toBeCloseTo(layout.logo.height)
        expect(first.font).toMatch(/^900 /)
        // Second line below the first by the first line's height.
        expect(Number(last.args[2]) - Number(first.args[2])).toBeGreaterThan(size(first))
        expect(calls.find((c) => c.op === 'rotate')?.args[0]).toBeCloseTo((-10 * Math.PI) / 180)
        const skew = calls.find((c) => c.op === 'transform' && c.args[2] !== 0)
        expect(skew?.args[2]).toBeCloseTo(Math.tan((-10 * Math.PI) / 180))
    })

    it('draws the sign texts on their baselines after the top-aligned headline', () => {
        const { ctx } = recorder()
        const baselines: string[] = []
        const fillText = ctx.fillText.bind(ctx)
        ctx.fillText = (text: string, x: number, y: number, maxWidth?: number) => {
            if (text === 'Sjoerd' || text === sign.payer) baselines.push(ctx.textBaseline)
            fillText(text, x, y, maxWidth)
        }
        drawShareImage(ctx, { ...sign, cta: 'x', headline: 'y' })
        expect(baselines).toEqual(Array(4).fill('alphabetic'))
    })

    it('never draws dark green text', () => {
        const { calls, ctx } = recorder()
        drawShareImage(ctx, { ...sign, cta: 'x', headline: 'y' })
        for (const c of texts(calls)) expect(c.fill).not.toBe(colors.darkGreen)
    })
})
