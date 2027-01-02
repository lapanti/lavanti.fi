/**
 * Browser glue for GoalBlock.astro: progressive enhancement of the copy-link control.
 * Without this script the control is a plain link to the goal's own page; with it, a click
 * puts that address on the clipboard instead, and says so in the block's live region, so
 * the reader stays where they are.
 */
document.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[data-goal-link]') : null
    if (!(link instanceof HTMLAnchorElement) || !navigator.clipboard) return
    const status = link.closest('.goal')?.querySelector('[data-goal-link-status]')

    event.preventDefault()
    navigator.clipboard.writeText(link.href).then(
        () => {
            if (status) status.textContent = link.dataset.copied ?? ''
        },
        () => {
            /* Clipboard access refused: follow the link, so the address bar shows it. */
            window.location.assign(link.href)
        }
    )
})
