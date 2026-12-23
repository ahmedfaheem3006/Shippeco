import { useEffect, useRef, useState } from 'react'
import { Calculator, MessageCircle, Phone } from 'lucide-react'
import { CONTACT } from '../../content/landingPageContent'
import { useLanding } from '../../content/landingI18n'
import { onAnchorClick } from './anchorScroll'

/** Regions the bar must never sit on top of (calculator, forms, CTAs, footer). */
const FAB_AVOID_SELECTOR = '[data-fab-avoid]'
const GAP = 8

type Box = { top: number; right: number; bottom: number; left: number }
function boxesOverlap(a: Box, b: Box, gap = GAP): boolean {
  return a.left < b.right + gap && a.right > b.left - gap && a.top < b.bottom + gap && a.bottom > b.top - gap
}

function isTyping(): boolean {
  const el = document.activeElement
  return el instanceof HTMLElement && (el.matches('input, textarea, select') || el.isContentEditable)
}

/**
 * Floating quick-contact bar from the reference design: WhatsApp · call ·
 * calculate. It steps aside (fades out, leaves the tab order) whenever it
 * would cover the calculator, a form, the hero buttons or the footer, while a
 * field has focus (mobile keyboard), and while the mobile menu is open.
 */
export function LandingFloatingContact() {
  const copy = useLanding()
  const slotRef = useRef<HTMLDivElement>(null)
  // Hidden until measured: the prerendered HTML never shows it over content.
  const [hidden, setHidden] = useState(true)

  useEffect(() => {
    let frame = 0
    const evaluate = () => {
      frame = 0
      const slot = slotRef.current
      if (!slot) return
      const r = slot.getBoundingClientRect()
      const menuOpen = !!document.querySelector('[data-testid="landing-menu-toggle"][aria-expanded="true"]')
      const blocked = Array.from(document.querySelectorAll<HTMLElement>(FAB_AVOID_SELECTOR)).some((el) => {
        const b = el.getBoundingClientRect()
        return b.width > 0 && b.height > 0 && boxesOverlap(r, b)
      })
      setHidden(menuOpen || isTyping() || blocked)
    }
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(evaluate) }
    evaluate()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    document.addEventListener('focusin', schedule)
    document.addEventListener('focusout', schedule)
    document.addEventListener('click', schedule)
    // Calculator steps change height without scrolling: watch the layout too.
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null
    ro?.observe(document.body)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      document.removeEventListener('focusin', schedule)
      document.removeEventListener('focusout', schedule)
      document.removeEventListener('click', schedule)
      ro?.disconnect()
    }
  }, [])

  const btn = 'shp-btn inline-flex h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-extrabold sm:flex-none sm:px-5'

  return (
    <div
      ref={slotRef}
      className="pointer-events-none fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 sm:inset-x-auto sm:bottom-6 sm:end-6"
      data-testid="landing-fab-slot"
    >
      <nav
        aria-label={copy.fab.region}
        data-hidden={hidden ? 'true' : 'false'}
        className="shp-fab pointer-events-auto flex gap-2 rounded-2xl border border-slate-200/80 bg-white/95 p-2 shadow-[0_18px_40px_-14px_rgba(6,20,46,0.45)] backdrop-blur"
        data-testid="landing-fab"
      >
        <a
          href={CONTACT.whatsappLink}
          target="_blank"
          rel="noreferrer"
          aria-label={copy.fab.whatsappAria}
          className={`${btn} bg-[#22c55e] text-white hover:bg-[#16a34a]`}
          data-testid="landing-fab-whatsapp"
        >
          <MessageCircle size={18} aria-hidden="true" />
          {copy.fab.whatsapp}
        </a>
        <a
          href={`tel:${CONTACT.phone}`}
          aria-label={copy.fab.callAria}
          className={`${btn} border border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50`}
          data-testid="landing-fab-call"
        >
          <Phone size={17} aria-hidden="true" />
          {copy.fab.call}
        </a>
        <a
          href="#quote"
          onClick={(e) => onAnchorClick(e, '#journey-origin')}
          className={`${btn} bg-[#1463ff] text-white hover:bg-[#0f52d6]`}
          data-testid="landing-fab-calculate"
        >
          <Calculator size={17} aria-hidden="true" />
          {copy.fab.calculate}
        </a>
      </nav>
    </div>
  )
}
