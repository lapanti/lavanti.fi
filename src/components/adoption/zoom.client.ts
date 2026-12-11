/**
 * Zoom lens on the adoption sign (spec: .agents/specs/sign-adoption/spec.md), as on a shop's
 * product photo: the lens follows the mouse over the sign and hides when it leaves; a tap opens
 * it at the tapped point (dragging still scrolls the page); typing a name rests it on the sticker,
 * so the name in the foot row can be read at the size it is printed. Geometry: src/lib/signSticker.ts.
 */

import { lensTransforms, STICKER_SPOT } from '../../lib/signSticker'

document.querySelectorAll<HTMLElement>('[data-sign]').forEach((figure) => {
    const svg = figure.querySelector<SVGSVGElement>('svg')
    const lens = figure.querySelector<SVGGElement>('[data-lens]')
    const view = figure.querySelector<SVGUseElement>('[data-lens-view]')
    if (!svg || !lens || !view) return

    const show = (x: number, y: number) => {
        const t = lensTransforms(x, y, svg.viewBox.baseVal)
        lens.setAttribute('transform', t.lens)
        view.setAttribute('transform', t.view)
        lens.setAttribute('visibility', 'visible')
    }
    const hide = () => lens.setAttribute('visibility', 'hidden')
    const signPoint = (event: PointerEvent) => {
        const m = svg.getScreenCTM()

        return m ? new DOMPoint(event.clientX, event.clientY).matrixTransform(m.inverse()) : null
    }
    const follow = (event: PointerEvent) => {
        const p = signPoint(event)
        if (p) show(p.x, p.y)
    }

    svg.addEventListener('pointermove', (event) => {
        if (event.pointerType === 'mouse') follow(event)
    })
    svg.addEventListener('pointerleave', (event) => {
        if (event.pointerType === 'mouse') hide()
    })
    svg.addEventListener('pointerdown', (event) => {
        if (event.pointerType !== 'mouse') follow(event)
    })
    // The form dispatches this when the name field changes.
    figure.addEventListener('signname', () => show(STICKER_SPOT.cx, STICKER_SPOT.cy))
})
