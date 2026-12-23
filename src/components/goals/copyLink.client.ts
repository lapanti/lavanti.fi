/**
 * Browser glue for GoalBlock.astro: progressive enhancement of the copy-link control.
 * Without this script the control is a plain link to the goal's anchor; with it, a click
 * also puts the goal's full address on the clipboard and says so in the block's live
 * region. The navigation to the anchor is left to the browser.
 */
document.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[data-goal-link]') : null
    if (!(link instanceof HTMLAnchorElement) || !navigator.clipboard) return
    const status = link.closest('.goal')?.querySelector('[data-goal-link-status]')

    navigator.clipboard.writeText(link.href).then(
        () => {
            if (status) status.textContent = link.dataset.copied ?? ''
        },
        () => {
            /* Clipboard access refused: the address bar still shows the link. */
        }
    )
})
