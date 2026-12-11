/**
 * The Adoptoi kyltti sign and share images (spec: .agents/specs/sign-adoption/spec.md).
 *
 * `SIGN` is the one geometry for the sign: `SignGraphic.astro` draws it as SVG, and `drawSign`
 * draws the same shapes on a canvas for the share PNG. The layout maths is pure so it can be
 * unit-tested with a fake context; the page script only loads fonts and images and calls
 * `drawShareImage`.
 *
 * The sign follows the print design: the photo from the top edge down to a stripe run, the name
 * below on deep forest and a foot row with the payer line, the small round name sticker and the
 * party logo. The stripes and the name are skewed 10° (vertical lines stay vertical, horizontals
 * rise to the right); the sticker and the foot row are level. The share PNG adds the zoom lens
 * over the sticker, so the adopter's name is readable.
 *
 * Share PNG chrome: deep forest ground, wordmark and Vihreät logo on a top row, 76 px side padding,
 * `lavanti.fi` in the call to action and one stripe run at the foot. Never dark green text or rules
 * on the deep forest ground, so the stripe runs blue to green from the ground down to the edge.
 */

import {
    BODY_FONT,
    DISPLAY_FONT,
    fitStickerLabel,
    fitStickerName,
    labelFont,
    LENS,
    lensCentre,
    type Measure,
    nameFont,
    STICKER,
    STICKER_SPOT,
} from './signSticker'
import { colors } from './styles'

export { BODY_FONT, DISPLAY_FONT } from './signSticker'

const DEEP_FOREST = '#163E35'

/** The sign's skew: tan(10°). In skewed units a point (x, y) is drawn at (x, y − SKEW·x). */
export const SKEW = Math.tan((10 * Math.PI) / 180)

/**
 * Sign geometry in SVG user units (also the canvas units at scale 1), 2:3 like the print file.
 * `stripes`, `firstName` and `lastName` are in skewed units, so their y is where they cross the
 * left edge; everything else is level.
 */
export const SIGN = {
    firstName: { size: 79, x: 54, y: 664.5 },
    height: 900,
    /** LAVANTI is set a little narrower than the font draws it, as in the print file. */
    lastName: { size: 175, width: 494, x: 54, y: 822.6 },
    /** The three-language Vihreät logo at the right of the foot row. */
    logo: { height: 40.5, width: 129.6, x: 421.4, y: 830 },
    payer: { size: 8.9, x: 49.5, y: 862 },
    /**
     * The photo, square, from the top edge down to the stripe run: hair 12 units from the top and
     * the whole shirt collar above the stripes, the face left of the sticker.
     */
    photo: { size: 1008, x: -381, y: -280.8 },
    /** Top of the five-band stripe run at the left edge, one band clear of LAURI. */
    stripes: { band: 14.4, top: 514.1 },
    width: 600,
} as const

/** The photo on the sign, shared by the SVG and the share PNG: the square close-up, uncropped. */
export const SIGN_PHOTO_ID = 'Lauri-Lavanti-kerrostalopihalla-lahikuva-nelio'
/** The logo on the sign itself: the three-language one, in every language. */
export const SIGN_LOGO = '/logos/Vihreat_Logo_HOR_NEG_FIN_SWE_ENG.png'

export const SIGN_COLORS = {
    background: DEEP_FOREST,
    /** LAURI LAVANTI. */
    candidate: colors.white,
    ghost: 'rgba(255, 255, 255, 0.6)',
    label: colors.white,
    /** The zoom lens's ring. */
    lens: colors.white,
    /** The adopter's name in the sticker. */
    name: colors.white,
    payer: colors.white,
    sticker: colors.darkGreen,
} as const

/**
 * Top to bottom: blue against the photo or ground, dark green at the edge. The share PNG's foot
 * and the sign's stripe run under the photo both use it.
 */
export const STRIPE_RUN = [colors.signalBlue, colors.brightSky, colors.aquaBlue, colors.brightGreen, colors.darkGreen]

/** The one share image: 3:4, the tallest the Instagram app keeps uncropped in feed and grid. */
export const SHARE_SIZE = { height: 1440, width: 1080 } as const

export const SHARE_PAD = 76
const STRIPE_BAND = 14
const TOP_ROW = 120
const GAP = 48
const SIGN_FRAME = 8

const SIZES = { cta: 44, headline: 92, logo: 64 } as const

/** The subset of CanvasRenderingContext2D the drawing uses, so tests can pass a recorder. */
export type CanvasLike = Pick<
    CanvasRenderingContext2D,
    | 'arc'
    | 'beginPath'
    | 'clip'
    | 'drawImage'
    | 'fill'
    | 'fillRect'
    | 'fillText'
    | 'measureText'
    | 'rect'
    | 'restore'
    | 'rotate'
    | 'save'
    | 'transform'
    | 'translate'
> & {
    fillStyle: CanvasRenderingContext2D['fillStyle']
    font: string
    textAlign: CanvasTextAlign
    textBaseline: CanvasTextBaseline
}

/** Greedy word wrap to `maxWidth` with the context's current font. A single long word keeps its own line. */
export const wrapText = (ctx: Pick<CanvasLike, 'measureText'>, text: string, maxWidth: number): string[] => {
    const lines: string[] = []
    let line = ''
    for (const word of text.split(/\s+/).filter(Boolean)) {
        const candidate = line ? `${line} ${word}` : word
        if (line && ctx.measureText(candidate).width > maxWidth) {
            lines.push(line)
            line = word
        } else {
            line = candidate
        }
    }
    if (line) lines.push(line)

    return lines
}

/** Largest font size from `max` down to `min` at which `text` fits `maxWidth` on one line. */
export const fitFontSize = (
    ctx: Pick<CanvasLike, 'font' | 'measureText'>,
    text: string,
    font: (size: number) => string,
    maxWidth: number,
    max: number,
    min: number
): number => {
    for (let size = max; size > min; size -= 2) {
        ctx.font = font(size)
        if (ctx.measureText(text).width <= maxWidth) return size
    }
    ctx.font = font(min)

    return min
}

export interface ShareLayout {
    cta: { size: number; y: number }
    headline: { lineHeight: number; size: number; y: number }
    logo: { height: number; y: number }
    sign: { scale: number; x: number; y: number }
    stripe: { band: number; y: number }
}

/** Where everything goes on a share image with `headlineLines` lines of headline. */
export const shareLayout = (headlineLines: number): ShareLayout => {
    const { height, width } = SHARE_SIZE
    const sizes = SIZES
    const stripeY = height - STRIPE_BAND * STRIPE_RUN.length
    const lineHeight = Math.round(sizes.headline * 1.02)
    const headlineY = SHARE_PAD + TOP_ROW
    const headlineBottom = headlineY + lineHeight * headlineLines
    const ctaY = stripeY - SHARE_PAD
    const signTop = headlineBottom + GAP
    const signBottom = ctaY - sizes.cta - GAP
    const scale = Math.min((width - 2 * SHARE_PAD) / SIGN.width, (signBottom - signTop) / SIGN.height)

    return {
        cta: { size: sizes.cta, y: ctaY },
        headline: { lineHeight, size: sizes.headline, y: headlineY },
        logo: { height: sizes.logo, y: SHARE_PAD },
        sign: { scale, x: (width - SIGN.width * scale) / 2, y: signTop },
        stripe: { band: STRIPE_BAND, y: stripeY },
    }
}

const display = (weight: number) => (size: number) => `${weight} ${size}px "${DISPLAY_FONT}"`

type LoadedImage = CanvasImageSource & { height: number; width: number }

export interface SignDrawing {
    ghost: string
    /** The name in the sticker ('' shows the ghost text); null draws no sticker (no name on the sign). */
    name: null | string
    payer: string
    photo: LoadedImage | null
    /** The party logo in the sign's foot row (`SIGN_LOGO`); null leaves the spot empty. */
    signLogo: LoadedImage | null
    text: { firstName: string; lastName: string; sticker: string }
}

/** Draws `text` centred on the sticker's label arc, one glyph at a time. */
const drawArcText = (ctx: CanvasLike, text: string, size: number) => {
    const { cx, cy, label } = STICKER
    ctx.font = labelFont(size)
    const widths = [...text].map((ch) => ctx.measureText(ch).width)
    let along = -widths.reduce((a, b) => a + b, 0) / 2
    ;[...text].forEach((ch, i) => {
        const angle = (along + widths[i] / 2) / label.r
        along += widths[i]
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(angle)
        ctx.fillText(ch, 0, -label.r)
        ctx.restore()
    })
}

/**
 * Draws the green sticker with its curved label and the name (or ghost text) fitted inside, at its
 * spot in the foot row.
 */
const drawSticker = (ctx: CanvasLike, sign: SignDrawing & { name: string }) => {
    const { cx, cy, r } = STICKER
    const measure: Measure = (text, font) => {
        ctx.font = font
        return ctx.measureText(text).width
    }
    ctx.save()
    ctx.translate(STICKER_SPOT.cx, STICKER_SPOT.cy)
    ctx.transform(STICKER_SPOT.scale, 0, 0, STICKER_SPOT.scale, 0, 0)
    ctx.translate(-cx, -cy)
    ctx.fillStyle = SIGN_COLORS.sticker
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, 2 * Math.PI)
    ctx.fill()

    ctx.textAlign = 'center'
    ctx.fillStyle = SIGN_COLORS.label
    drawArcText(ctx, sign.text.sticker, fitStickerLabel(sign.text.sticker, measure))

    const name = sign.name.trim()
    const fit = fitStickerName(name || sign.ghost, measure)
    ctx.fillStyle = name ? SIGN_COLORS.name : SIGN_COLORS.ghost
    ctx.font = nameFont(fit.size)
    fit.lines.forEach((line, i) => ctx.fillText(line, cx, cy + fit.ys[i]))
    ctx.restore()
}

/** The stripe run, the ground below the photo and the skewed name, in skewed units. */
const drawSkewed = (ctx: CanvasLike, sign: SignDrawing) => {
    const { band, top } = SIGN.stripes
    ctx.save()
    ctx.transform(1, -SKEW, 0, 1, 0, 0)
    // Ground over the photo below the stripes; tall enough to cover the bottom corners once skewed.
    ctx.fillStyle = SIGN_COLORS.background
    ctx.fillRect(0, top + band * STRIPE_RUN.length, SIGN.width, SIGN.height)
    STRIPE_RUN.forEach((color, i) => {
        ctx.fillStyle = color
        ctx.fillRect(0, top + i * band, SIGN.width, band)
    })

    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'left'
    ctx.fillStyle = SIGN_COLORS.candidate
    ctx.font = display(900)(SIGN.firstName.size)
    ctx.fillText(sign.text.firstName.toUpperCase(), SIGN.firstName.x, SIGN.firstName.y)
    ctx.font = display(900)(SIGN.lastName.size)
    ctx.fillText(sign.text.lastName.toUpperCase(), SIGN.lastName.x, SIGN.lastName.y, SIGN.lastName.width)
    ctx.restore()
}

/** The sign's art in sign units, in the SVG's order: ground, photo, stripes and name, foot row, sticker. */
const drawArt = (ctx: CanvasLike, sign: SignDrawing) => {
    // Every sign text sits on its baseline, whatever the caller left set (the share headline: top).
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = SIGN_COLORS.background
    ctx.fillRect(0, 0, SIGN.width, SIGN.height)
    if (sign.photo) {
        const { size, x: px, y: py } = SIGN.photo
        ctx.drawImage(sign.photo, px, py, size, (size * sign.photo.height) / sign.photo.width)
    }
    drawSkewed(ctx, sign)

    ctx.textAlign = 'left'
    ctx.fillStyle = SIGN_COLORS.payer
    ctx.font = `400 ${SIGN.payer.size}px "${BODY_FONT}"`
    ctx.fillText(sign.payer, SIGN.payer.x, SIGN.payer.y)
    if (sign.signLogo) {
        const { height, width, x: lx, y: ly } = SIGN.logo
        ctx.drawImage(sign.signLogo, lx, ly, width, height)
    }

    if (sign.name !== null) drawSticker(ctx, { ...sign, name: sign.name })
}

/**
 * The zoom lens resting on the sticker, as on the page while a name is typed: a white ring, and
 * inside it the sign `LENS.zoom` times larger around the sticker, so the name reads in the feed.
 */
const drawLens = (ctx: CanvasLike, sign: SignDrawing) => {
    const { cx, cy } = STICKER_SPOT
    const c = lensCentre(cx, cy, SIGN)
    ctx.save()
    // The SVG strokes the ring on the clip edge; a disc under a smaller clip draws the same ring.
    ctx.fillStyle = SIGN_COLORS.lens
    ctx.beginPath()
    ctx.arc(c.x, c.y, LENS.r + LENS.ring / 2, 0, 2 * Math.PI)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(c.x, c.y, LENS.r - LENS.ring / 2, 0, 2 * Math.PI)
    ctx.clip()
    ctx.translate(c.x, c.y)
    ctx.transform(LENS.zoom, 0, 0, LENS.zoom, 0, 0)
    ctx.translate(-cx, -cy)
    drawArt(ctx, sign)
    ctx.restore()
}

/** The sign at (x, y), `scale` times its SVG size; with a sticker, the zoom lens rests on it. */
export const drawSign = (ctx: CanvasLike, x: number, y: number, scale: number, sign: SignDrawing): void => {
    ctx.save()
    ctx.translate(x, y)
    ctx.transform(scale, 0, 0, scale, 0, 0)
    // The skewed ground and type reach past the sign's edges; the SVG viewBox clips them itself.
    ctx.beginPath()
    ctx.rect(0, 0, SIGN.width, SIGN.height)
    ctx.clip()
    drawArt(ctx, sign)
    if (sign.name !== null) drawLens(ctx, sign)
    ctx.restore()
}

export interface ShareDrawing extends SignDrawing {
    cta: string
    headline: string
}

/** NameLogo.astro's first name over surname: 22 px over 48 px (h1), weight 900, line-height 1. */
export const WORDMARK = { firstRatio: 22 / 48, weight: 900 } as const

/**
 * The site's name mark, as NameLogo.astro sets it: LAURI over LAVANTI on two line-height-1
 * lines, then rotate(-10deg) skew(-10deg) about the centre of that box. The box's top-left is
 * (x, y) and its height `height`, before the transform.
 */
const drawWordmark = (
    ctx: CanvasLike,
    x: number,
    y: number,
    height: number,
    text: { firstName: string; lastName: string }
) => {
    const last = height / (1 + WORDMARK.firstRatio)
    const first = last * WORDMARK.firstRatio
    const font = display(WORDMARK.weight)
    const firstName = text.firstName.toUpperCase()
    const lastName = text.lastName.toUpperCase()
    ctx.font = font(last)
    const lastMetrics = ctx.measureText(lastName)
    ctx.font = font(first)
    const firstMetrics = ctx.measureText(firstName)
    const width = Math.max(lastMetrics.width, firstMetrics.width)
    /** Baseline within a line-height-1 line box: half the leading, then the ascent (CSS inline layout). */
    const baseline = (m: TextMetrics, size: number) => {
        const ascent = m.fontBoundingBoxAscent ?? 0.8 * size
        const descent = m.fontBoundingBoxDescent ?? 0.2 * size

        return (size - ascent - descent) / 2 + ascent
    }
    ctx.save()
    ctx.translate(x + width / 2, y + height / 2)
    ctx.rotate((-10 * Math.PI) / 180)
    ctx.transform(1, 0, Math.tan((-10 * Math.PI) / 180), 1, 0, 0)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = colors.white
    ctx.fillText(firstName, -width / 2, -height / 2 + baseline(firstMetrics, first))
    ctx.font = font(last)
    ctx.fillText(lastName, -width / 2, -height / 2 + first + baseline(lastMetrics, last))
    ctx.restore()
}

/** One share PNG: chrome, headline, the adopter's sign and the call to action. */
export const drawShareImage = (ctx: CanvasLike, drawing: ShareDrawing): ShareLayout => {
    const { height, width } = SHARE_SIZE
    const inner = width - 2 * SHARE_PAD
    ctx.fillStyle = DEEP_FOREST
    ctx.fillRect(0, 0, width, height)

    const { headline: headlineSize } = SIZES
    ctx.font = display(800)(headlineSize)
    const lines = wrapText(ctx, drawing.headline, inner)
    const layout = shareLayout(lines.length)
    drawWordmark(ctx, SHARE_PAD, layout.logo.y, layout.logo.height, drawing.text)

    ctx.fillStyle = colors.white
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.font = display(800)(layout.headline.size)
    lines.forEach((line, i) => ctx.fillText(line, SHARE_PAD, layout.headline.y + i * layout.headline.lineHeight))

    // The sign shares the deep forest ground, so a white frame sets it off like a real board.
    const frame = SIGN_FRAME
    ctx.fillStyle = colors.white
    ctx.fillRect(
        layout.sign.x - frame,
        layout.sign.y - frame,
        SIGN.width * layout.sign.scale + 2 * frame,
        SIGN.height * layout.sign.scale + 2 * frame
    )
    drawSign(ctx, layout.sign.x, layout.sign.y, layout.sign.scale, drawing)

    ctx.fillStyle = colors.oat
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    fitFontSize(ctx, drawing.cta, display(700), inner, layout.cta.size, 24)
    ctx.fillText(drawing.cta, SHARE_PAD, layout.cta.y)

    STRIPE_RUN.forEach((color, i) => {
        ctx.fillStyle = color
        ctx.fillRect(0, layout.stripe.y + i * layout.stripe.band, width, layout.stripe.band)
    })

    return layout
}
