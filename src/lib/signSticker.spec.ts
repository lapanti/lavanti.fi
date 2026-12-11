import { describe, expect, it } from 'vitest'

import {
    estimateWidth,
    fitStickerLabel,
    fitStickerName,
    LABEL_ARC,
    labelArcPath,
    labelFont,
    LENS,
    lensTransforms,
    type Measure,
    nameFont,
    STICKER,
    STICKER_SPOT,
    stickerTransform,
    twoLineSplits,
} from './signSticker'

/** Big Shoulders Display bold widths (em) measured in Chrome, for names that exercise the fit. */
const MEASURED: Record<string, number> = {
    'Anna-Liisa Väisänen-Ødeg': 8.95,
    'Sinun nimesi': 4.42,
    'Väisänen-Ødeg': 5.12,
    WWWWWWWWWWWWWWWWWWWWWWWW: 15.97,
}

/** IBM Plex Sans regular widths (em) measured in Chrome for the sticker labels. */
const LABELS: Record<string, number> = {
    'Den här skylten adopterades av': 14.12,
    'Tämän kyltin adoptoi': 9.35,
}

const size = (font: string) => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1])

/** Half a unit per character at the font size, like the share image recorder. */
const halfEm: Measure = (text, font) => text.length * 0.5 * size(font)

/** Half-chord of the sticker circle at `dy` from its centre. */
const halfChord = (dy: number) => Math.sqrt(STICKER.r ** 2 - dy ** 2)

describe('STICKER', () => {
    it('keeps every name line inside the circle at the line’s outermost edge', () => {
        // Cap height about 0.81 em above the baseline, descenders 0.25 em below.
        const extent = (y: number, s: number) => Math.max(Math.abs(y - 0.81 * s), Math.abs(y + 0.25 * s))
        const { nameOne, nameTwo } = STICKER
        expect(nameOne.width).toBeLessThan(2 * halfChord(extent(nameOne.y, nameOne.max)))
        for (const y of nameTwo.ys) expect(nameTwo.width).toBeLessThan(2 * halfChord(extent(y, nameTwo.max)))
    })

    it('stays on the sign', () => {
        expect(STICKER.cx + STICKER.r).toBeLessThanOrEqual(600)
        expect(STICKER.cy - STICKER.r).toBeGreaterThanOrEqual(0)
    })

    it('puts the label arc inside the circle, clear of the name', () => {
        const { label, nameOne, nameTwo, r } = STICKER
        expect(label.r + label.size * 0.81).toBeLessThan(r)
        // The arc's ends (its lowest points) fall outside each name line's box: beside it or above it.
        const half = ((label.maxAngle / 2) * Math.PI) / 180
        const end = { x: label.r * Math.sin(half), y: -label.r * Math.cos(half) }
        const boxes = [
            { halfWidth: nameOne.width / 2, top: nameOne.y - 0.81 * nameOne.max },
            { halfWidth: nameTwo.width / 2, top: nameTwo.ys[0] - 0.81 * nameTwo.max },
        ]
        for (const box of boxes) expect(end.x > box.halfWidth + 3 || end.y < box.top).toBe(true)
    })
})

describe('labelArcPath', () => {
    it('runs clockwise over the top, symmetric about the centre', () => {
        const [, x1, y1, , , , , , , x2, y2] = labelArcPath().split(' ')
        expect(Number(x1) + Number(x2)).toBeCloseTo(2 * STICKER.cx, 1)
        expect(Number(y1)).toBeCloseTo(Number(y2))
        expect(Number(y1)).toBeLessThan(STICKER.cy)
        expect(labelArcPath()).toContain(`A ${STICKER.label.r} ${STICKER.label.r} 0 0 1`)
    })
})

describe('estimateWidth', () => {
    it.each(Object.entries(MEASURED))('never under-estimates %s', (text, em) => {
        expect(estimateWidth(text, nameFont(40))).toBeGreaterThanOrEqual(em * 40)
        expect(estimateWidth(text, nameFont(40))).toBeLessThan(em * 40 * 1.25)
    })

    it.each(Object.entries(LABELS))('never under-estimates the label %s', (text, em) => {
        expect(estimateWidth(text, labelFont(20))).toBeGreaterThanOrEqual(em * 20)
    })

    it('reads body text wider than display text', () => {
        expect(estimateWidth('Den här skylten', labelFont(15))).toBeGreaterThan(
            estimateWidth('Den här skylten', nameFont(15))
        )
        expect(estimateWidth('x', 'bold serif')).toBeGreaterThan(0)
    })
})

describe('twoLineSplits', () => {
    it('breaks at spaces and after hyphens', () => {
        expect(twoLineSplits('Anna-Liisa Väisänen')).toEqual([
            ['Anna-', 'Liisa Väisänen'],
            ['Anna-Liisa', 'Väisänen'],
        ])
    })

    it('halves a name with nowhere to break', () => {
        expect(twoLineSplits('Abcdefgh')).toEqual([['Abcd', 'efgh']])
        expect(twoLineSplits('A')).toEqual([])
    })
})

describe('fitStickerName', () => {
    const real: Measure = (text, font) => (MEASURED[text] ?? estimateWidth(text, font) / size(font)) * size(font)

    it('keeps a short name on one line at full size', () => {
        expect(fitStickerName('Sjoerd', halfEm)).toEqual({
            lines: ['Sjoerd'],
            size: STICKER.nameOne.max,
            ys: [STICKER.nameOne.y],
        })
    })

    it('keeps the ghost text on one line', () => {
        const fit = fitStickerName('Sinun nimesi', real)
        expect(fit.lines).toEqual(['Sinun nimesi'])
        expect(fit.size).toBeGreaterThanOrEqual(STICKER.nameOne.min)
    })

    it('wraps a 24-character name onto two lines that both fit', () => {
        const fit = fitStickerName('Anna-Liisa Väisänen-Ødeg', real)
        expect(fit.lines).toEqual(['Anna-Liisa', 'Väisänen-Ødeg'])
        expect(fit.ys).toEqual([...STICKER.nameTwo.ys])
        for (const line of fit.lines) expect(real(line, nameFont(fit.size))).toBeLessThanOrEqual(STICKER.nameTwo.width)
    })

    it('fits 24 of the widest letter, on the server estimate too', () => {
        for (const measure of [real, estimateWidth]) {
            const fit = fitStickerName('W'.repeat(24), measure)
            expect(fit.lines).toHaveLength(2)
            for (const line of fit.lines) {
                expect(measure(line, nameFont(fit.size))).toBeLessThanOrEqual(STICKER.nameTwo.width)
            }
        }
    })

    it('shrinks a slightly long name on one line before wrapping it', () => {
        const fit = fitStickerName('Ab', (text, font) => 4 * size(font))
        // 4 em at 76 is 304 units against 255: 76 × 255 / 304 = 63.75, rounded down to a half.
        expect(fit).toEqual({ lines: ['Ab'], size: 63.5, ys: [STICKER.nameOne.y] })
    })

    it('stays on one line when wrapping would not make it larger', () => {
        const fit = fitStickerName('Ab', (text, font) => (text === 'Ab' ? 6 : 100) * size(font))
        // 42.5 is under the one-line minimum, but one letter per line is far smaller still.
        expect(fit).toEqual({ lines: ['Ab'], size: 42.5, ys: [STICKER.nameOne.y] })
    })
})

describe('fitStickerLabel', () => {
    const real: Measure = (text, font) => (LABELS[text] ?? 0) * size(font)

    it('sets the Finnish label at full size within the arc', () => {
        expect(fitStickerLabel('Tämän kyltin adoptoi', real)).toBe(STICKER.label.size)
        expect(real('Tämän kyltin adoptoi', labelFont(STICKER.label.size))).toBeLessThanOrEqual(LABEL_ARC)
    })

    it('shrinks the longer Swedish label to fit the arc', () => {
        const fit = fitStickerLabel('Den här skylten adopterades av', estimateWidth)
        expect(fit).toBeLessThanOrEqual(STICKER.label.size)
        expect(estimateWidth('Den här skylten adopterades av', labelFont(fit))).toBeLessThanOrEqual(LABEL_ARC)
        expect(fit).toBeGreaterThan(STICKER.label.size / 2)
    })
})

describe('stickerTransform', () => {
    it('maps the sticker geometry onto its spot', () => {
        expect(stickerTransform({ cx: 366, cy: 843, scale: 0.5 })).toBe(
            `translate(366 843) scale(0.5) translate(${-STICKER.cx} ${-STICKER.cy})`
        )
    })
})

describe('lensTransforms', () => {
    const sign = { height: 900, width: 600 }
    const edge = LENS.r + LENS.ring / 2

    it('centres the lens on the point and magnifies around it', () => {
        expect(lensTransforms(300, 400, sign)).toEqual({
            lens: 'translate(300 400)',
            view: `scale(${LENS.zoom}) translate(-300 -400)`,
        })
    })

    it('keeps the whole ring on the sign near an edge, still looking at the point', () => {
        expect(lensTransforms(0, 900, sign)).toEqual({
            lens: `translate(${edge} ${900 - edge})`,
            view: `scale(${LENS.zoom}) translate(0 -900)`,
        })
    })

    it('fits the whole magnified sticker inside the lens', () => {
        expect(STICKER.r * STICKER_SPOT.scale * LENS.zoom).toBeLessThan(LENS.r - LENS.ring / 2)
    })
})
