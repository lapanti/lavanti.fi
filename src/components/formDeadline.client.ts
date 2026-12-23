// Static builds and open or restored tabs can outlive the deadline. The server checks independently.
const notice = document.getElementById('suljettu')!
const form = document.getElementById('lomake')!
const deadline = Number(notice.dataset.closesAt)
let timer: number

const refresh = () => {
    window.clearTimeout(timer)
    const remaining = deadline - Date.now()
    if (remaining > 0 && location.hash !== '#suljettu') {
        // A single timeout months ahead would overflow the browser's signed 32-bit delay.
        timer = window.setTimeout(refresh, Math.min(remaining, 86_400_000))
        return
    }
    const focused = form.contains(document.activeElement)
    notice.classList.add('closed')
    if (focused) notice.focus()
}
refresh()
window.addEventListener('pageshow', refresh)
window.addEventListener('hashchange', refresh)
form.addEventListener(
    'submit',
    (event) => {
        if (Date.now() < deadline) return
        event.preventDefault()
        event.stopImmediatePropagation()
        refresh()
    },
    true
)

export {}
