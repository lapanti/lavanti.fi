// A closed disclosure prints as its heading alone, so paper gets every folded section open.
window.addEventListener('beforeprint', () => {
    for (const section of document.querySelectorAll('details.goal-fold')) {
        section.setAttribute('open', '')
    }
})
