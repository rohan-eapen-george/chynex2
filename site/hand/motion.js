import './diagram.js'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
if ('IntersectionObserver' in window) {
  // Leave content visible by default. Play once on entry, never on the way back.
  const entry = new IntersectionObserver((items, observer) => {
    for (const item of items) {
      if (!item.isIntersecting) continue
      const el = item.target
      observer.unobserve(el)
      if (reduced.matches || item.boundingClientRect.top < 0) continue
      // A second heading may already be in view on the short Research hero.
      if (document.documentElement.classList.contains('opening')) continue
      if (el.closest(':target') && item.boundingClientRect.top < innerHeight * .5) continue
      el.classList.add('enter')
    }
  }, {threshold: .08})
  document.querySelectorAll('h2,.study article').forEach(el => entry.observe(el))
  reduced.addEventListener('change', () => {
    if (!reduced.matches) return
    document.querySelectorAll('.enter').forEach(el => el.classList.remove('enter'))
  })
}
