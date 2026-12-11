/**
 * The round name sticker on the Adoptoi kyltti sign (spec: .agents/specs/sign-adoption/spec.md).
 *
 * The sticker is a small green circle in the sign's foot row (`STICKER_SPOT`), as printed, and a
 * zoom lens (`LENS`) shows it closer. `STICKER` is its geometry at a size where the text is easy
 * to lay out. The label ("Tämän kyltin adoptoi") runs along the top of the circle, and the adopter's
 * name sits in the middle: one line when it fits large enough, otherwise two, and the font
 * shrinks until every line fits the circle's chord at its height, so a 24-character name never
 * spills out. The layout is pure: the SVG sign (server and browser) and the canvas share image
 * all call `fitStickerName` with their own `measure`. No imports, so the form script can bundle
 * it without the share image code.
 */

export const DISPLAY_FONT = 'Big Shoulders Display'
export const BODY_FONT = 'IBM Plex Sans'

/** Sticker geometry in sign units. Name baselines are relative to the centre. */
export const STICKER = {
    cx: 445,
    cy: 353,
    /** The label's baseline arc: radius, and the widest angle (degrees) it may span over the top. */
    label: { maxAngle: 150, r: 126, size: 25.5 },
    /** One name line, at most `max` units tall; below `min` it wraps instead. */
    nameOne: { max: 76, min: 48, width: 255, y: 32 },
    /** Two name lines: the lower one sits low in the circle, so both get its narrower chord. */
    nameTwo: { max: 57, width: 236, ys: [0, 61] },
    r: 153,
} as const

/**
 * Where the sticker sits on the printed sign: small, in the foot row between the payer line and
 * the logo, below LAVANTI, as in the print draft. `scale` maps the `STICKER` geometry onto it.
 */
export const STICKER_SPOT = { cx: 366, cy: 843, scale: 48 / STICKER.r } as const

/**
 * The zoom lens, as on a shop's product photo: a round view `zoom` times the sign that follows
 * the mouse, opens where a finger taps, and rests on the sticker while a name is typed. At this
 * zoom the whole sticker fits inside the lens.
 */
export const LENS = { r: 115, ring: 5, zoom: 2.2 } as const

/** SVG transform that draws the `STICKER` geometry centred at (cx, cy), `scale` times its size. */
export const stickerTransform = ({ cx, cy, scale }: { cx: number; cy: number; scale: number }): string =>
    `translate(${cx} ${cy}) scale(${Number(scale.toFixed(4))}) translate(${-STICKER.cx} ${-STICKER.cy})`

/** Where the lens sits when it looks at sign point (x, y): there, moved so the whole ring stays on the sign. */
export const lensCentre = (
    x: number,
    y: number,
    { height, width }: { height: number; width: number }
): { x: number; y: number } => {
    const edge = LENS.r + LENS.ring / 2
    const clamp = (n: number, max: number) => Math.min(Math.max(n, edge), max - edge)

    return { x: clamp(x, width), y: clamp(y, height) }
}

/**
 * Transforms for the lens looking at sign point (x, y): the view magnifies the sign around that
 * point, and the lens itself is kept inside a `width` × `height` sign, so near an edge it shifts
 * inwards instead of being cut off, still showing the point in its centre.
 */
export const lensTransforms = (
    x: number,
    y: number,
    { height, width }: { height: number; width: number }
): { lens: string; view: string } => {
    const f = (n: number) => Number(n.toFixed(2))
    const c = lensCentre(x, y, { height, width })

    return {
        lens: `translate(${f(c.x)} ${f(c.y)})`,
        view: `scale(${LENS.zoom}) translate(${f(-x)} ${f(-y)})`,
    }
}

/** Width of `text` set in a CSS `font` such as `400 20px "Big Shoulders Display"`. */
export type Measure = (text: string, font: string) => number

export const nameFont = (size: number): string => `400 ${size}px "${DISPLAY_FONT}"`
export const labelFont = (size: number): string => `400 ${size}px "${BODY_FONT}"`

const NARROW = new Set([..." -.,'’iIjlftr"])
const WIDE = new Set([...'mwMWÆØŒ@'])

/**
 * A server-side stand-in for measureText, from per-character widths of Big Shoulders Display
 * and IBM Plex Sans, rounded up. Over-estimating only makes a name a little smaller.
 */
export const estimateWidth: Measure = (text, font) => {
    const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 16)
    const body = font.includes(BODY_FONT)
    let em = 0
    for (const ch of text) {
        if (body) em += NARROW.has(ch) ? 0.3 : WIDE.has(ch) ? 0.85 : 0.56
        else em += NARROW.has(ch) ? 0.22 : WIDE.has(ch) ? 0.68 : ch === ch.toUpperCase() ? 0.45 : 0.4
    }

    return em * size * 1.08
}

/** Largest size up to `max` at which `text` is at most `width` wide (widths scale with size). */
const sizeToFit = (text: string, measure: Measure, font: (size: number) => string, width: number, max: number) => {
    const w = measure(text, font(max))
    if (w <= width) return max

    return Math.floor(((max * width) / w) * 2) / 2
}

/** Ways to put a name on two lines: at each space (dropped) and after each hyphen (kept). */
export const twoLineSplits = (name: string): [string, string][] => {
    const splits: [string, string][] = []
    for (let i = 1; i < name.length - 1; i++) {
        if (name[i] === ' ') splits.push([name.slice(0, i), name.slice(i + 1)])
        else if (name[i] === '-') splits.push([name.slice(0, i + 1), name.slice(i + 1)])
    }
    // A name with nowhere to break still wraps, halfway, rather than shrinking to a sliver.
    if (!splits.length && name.length > 1) {
        const half = Math.ceil(name.length / 2)
        splits.push([name.slice(0, half), name.slice(half)])
    }

    return splits.filter(([a, b]) => a.trim() && b.trim())
}

export interface StickerText {
    lines: string[]
    size: number
    /** Baselines relative to the sticker centre, one per line. */
    ys: number[]
}

/** The name (or ghost text) inside the sticker: one line if it fits large enough, else two. */
export const fitStickerName = (name: string, measure: Measure): StickerText => {
    const { nameOne: one, nameTwo: two } = STICKER
    const oneSize = sizeToFit(name, measure, nameFont, one.width, one.max)
    if (oneSize >= one.min) return { lines: [name], size: oneSize, ys: [one.y] }

    let best: StickerText | undefined
    for (const lines of twoLineSplits(name)) {
        const size = Math.min(...lines.map((l) => sizeToFit(l, measure, nameFont, two.width, two.max)))
        if (!best || size > best.size) best = { lines, size, ys: [...two.ys] }
    }

    return best && best.size > oneSize ? best : { lines: [name], size: oneSize, ys: [one.y] }
}

/** Length of the label arc at its widest. */
export const LABEL_ARC = (STICKER.label.r * STICKER.label.maxAngle * Math.PI) / 180

/** The label's size: the largest up to `label.size` at which it fits the arc. */
export const fitStickerLabel = (label: string, measure: Measure): number =>
    sizeToFit(label, measure, labelFont, LABEL_ARC, STICKER.label.size)

/**
 * The SVG path the label runs along: an arc over the top of the sticker, clockwise, as wide as
 * `maxAngle` allows. The text is centred on it, so a short label simply uses less of it.
 */
export const labelArcPath = (): string => {
    const { cx, cy, label } = STICKER
    const half = ((label.maxAngle / 2) * Math.PI) / 180
    const dx = label.r * Math.sin(half)
    const y = cy - label.r * Math.cos(half)
    const f = (n: number) => Number(n.toFixed(2))

    return `M ${f(cx - dx)} ${f(y)} A ${label.r} ${label.r} 0 0 1 ${f(cx + dx)} ${f(y)}`
}
