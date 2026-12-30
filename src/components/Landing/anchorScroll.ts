import type { MouseEvent } from 'react'

/** Smooth in-page scroll that leaves the heading below the fixed navbar. */
export function scrollToSection(hash: string, focusSelector?: string) {
  const el = document.querySelector(hash) as HTMLElement | null
  if (!el) return false
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const top = el.getBoundingClientRect().top + window.scrollY - 84
  window.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' })
  if (history.replaceState) history.replaceState(history.state, '', window.location.pathname + window.location.search + hash)
  if (focusSelector) {
    window.setTimeout(() => (document.querySelector(focusSelector) as HTMLElement | null)?.focus({ preventScroll: true }), reduce ? 0 : 550)
  }
  return true
}

export function onAnchorClick(e: MouseEvent<HTMLAnchorElement>, focusSelector?: string) {
  const href = e.currentTarget.getAttribute('href') || ''
  if (!href.startsWith('#')) return
  if (scrollToSection(href, focusSelector)) e.preventDefault()
}
