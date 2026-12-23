import { useEffect, useState } from 'react'
import { Globe, Menu, X } from 'lucide-react'
import shippecLogo from '../../assets/shippec.jpeg'
import { usePublicLang } from '../../i18n/publicLang'
import { useLanding } from '../../content/landingI18n'
import { CustomerMenu } from '../../customer/CustomerMenu'

import { onAnchorClick } from './anchorScroll'

/**
 * Transparent navy navbar over the hero; becomes solid (with blur) once the
 * page scrolls. Public links + language switch + customer login / account.
 * There is deliberately no link to the staff (ERP) login.
 */
export function LandingHeader() {
  const copy = useLanding()
  const toggleLang = usePublicLang((s) => s.toggle)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [active, setActive] = useState<string>('')

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24)
      // Back at the top (hero in view): no section link is "current".
      if (window.scrollY < window.innerHeight * 0.5) setActive('')
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Highlight the section currently in view.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const ids = copy.nav.map((n) => n.href.slice(1))
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[]
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (visible) setActive(`#${visible.target.id}`)
      },
      { rootMargin: '-40% 0px -55% 0px', threshold: [0, 0.25, 0.5] }
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [copy.nav])

  useEffect(() => {
    if (!mobileOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [mobileOpen])

  // The mobile menu never stays open behind the desktop navbar.
  useEffect(() => {
    if (!mobileOpen || typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = () => { if (mq.matches) setMobileOpen(false) }
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [mobileOpen])

  const solid = scrolled || mobileOpen

  return (
    <header
      className={`shp-nav fixed inset-x-0 top-0 z-50 transition-[background-color,box-shadow,backdrop-filter] duration-300 ${
        solid ? 'bg-[#071a3d]/90 backdrop-blur-md shadow-[0_8px_30px_-12px_rgba(0,0,0,0.5)]' : 'bg-gradient-to-b from-[#06142e]/70 to-transparent'
      }`}
      data-testid="landing-header"
    >
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <a href="/" className="flex shrink-0 items-center gap-2.5" aria-label="SHIPPEC">
          <span className="flex h-11 items-center rounded-xl bg-white px-2.5 shadow-sm">
            <img src={shippecLogo} alt="شيب بيك SHIPPEC" width={88} height={40} className="h-8 w-auto object-contain" />
          </span>
        </a>

        <nav className="hidden items-center gap-1 lg:flex" aria-label={copy.lang === 'ar' ? 'التنقل الرئيسي' : 'Main navigation'}>
          {copy.nav.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={(e) => onAnchorClick(e)}
              aria-current={active === link.href ? 'true' : undefined}
              className={`shp-nav-link relative rounded-full px-3.5 py-2 text-sm font-bold transition-colors ${
                active === link.href ? 'text-white' : 'text-white/75 hover:text-white'
              }`}
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <button
            type="button"
            onClick={toggleLang}
            aria-label={copy.langSwitchAria}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-3 py-1.5 text-xs font-bold text-white transition hover:border-white/40 hover:bg-white/10"
            data-testid="landing-lang-toggle"
          >
            <Globe size={14} aria-hidden="true" />
            {copy.langSwitch}
          </button>
          <CustomerMenu variant="dark" />
        </div>

        <div className="flex items-center gap-1 lg:hidden">
          <button
            type="button"
            onClick={toggleLang}
            aria-label={copy.langSwitchAria}
            className="rounded-full px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/10"
          >
            {copy.langSwitch}
          </button>
          <button
            type="button"
            className="rounded-xl p-2 text-white hover:bg-white/10"
            aria-label={mobileOpen ? copy.menuClose : copy.menuOpen}
            aria-expanded={mobileOpen}
            aria-controls="landing-mobile-nav"
            onClick={() => setMobileOpen((v) => !v)}
            data-testid="landing-menu-toggle"
          >
            <span key={mobileOpen ? 'x' : 'menu'} className="shp-icon-swap block" aria-hidden="true">
              {mobileOpen ? <X size={24} /> : <Menu size={24} />}
            </span>
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav id="landing-mobile-nav" className="shp-menu-in border-t border-white/10 bg-[#071a3d] px-4 pb-5 pt-2 lg:hidden">
          <ul className="flex flex-col">
            {copy.nav.map((link, i) => (
              <li key={link.href} className="shp-menu-item" style={{ animationDelay: `${0.04 + i * 0.035}s` }}>
                <a
                  href={link.href}
                  onClick={(e) => { setMobileOpen(false); onAnchorClick(e) }}
                  aria-current={active === link.href ? 'true' : undefined}
                  className={`flex min-h-[48px] items-center justify-between border-b border-white/5 py-3 text-[15px] font-bold transition-colors ${
                    active === link.href ? 'text-[#4aa3ff]' : 'text-white/90 hover:text-white'
                  }`}
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="shp-menu-item mt-4" style={{ animationDelay: `${0.04 + copy.nav.length * 0.035}s` }}>
            <CustomerMenu variant="dark" compact onNavigate={() => setMobileOpen(false)} />
          </div>
        </nav>
      )}
    </header>
  )
}
