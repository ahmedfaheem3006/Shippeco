import { useEffect, useRef, type CSSProperties } from 'react'
import { BadgeCheck, Building2, MapPin, MessageCircle, Calculator } from 'lucide-react'
import heroImage from '../../assets/landing/shippec hero.webp'
import { CONTACT } from '../../content/landingPageContent'
import { useLanding } from '../../content/landingI18n'
import { onAnchorClick } from './anchorScroll'

const TRUST_ICONS = [BadgeCheck, MapPin, Building2]

/**
 * Full-bleed hero on the supplied SHIPPEC photo (van, branded boxes,
 * warehouse, cargo plane). The van sits on the left; the copy sits on the
 * right in Arabic (mirrored for English) over a navy gradient that only
 * darkens the copy side, so the van stays bright. The photo is the LCP
 * element: never lazy-loaded, fetchpriority=high, explicit dimensions.
 * Entrance motion is CSS (visible without JS in the prerendered HTML);
 * the light parallax is desktop-only and off for reduced motion.
 */
export function LandingHero() {
  const copy = useLanding()
  const imgRef = useRef<HTMLImageElement>(null)
  const ar = copy.dir === 'rtl'

  useEffect(() => {
    const img = imgRef.current
    if (!img || typeof window === 'undefined') return
    const mq = window.matchMedia?.('(min-width: 1024px) and (prefers-reduced-motion: no-preference) and (hover: hover)')
    if (!mq?.matches) return
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const y = Math.min(window.scrollY, 900)
        img.style.transform = `translate3d(0, ${y * 0.12}px, 0) scale(1.04)`
      })
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf) }
  }, [])

  return (
    <section className="shp-hero relative isolate overflow-hidden bg-[#06142e]" aria-labelledby="hero-title" data-testid="landing-hero">
      {/* Photo */}
      {/* Mobile: the photo keeps its own band at the top (van fully visible); md+: full-bleed behind the copy. */}
      <div className="absolute inset-x-0 top-0 -z-10 h-[78vw] max-h-[560px] overflow-hidden md:inset-0 md:h-auto md:max-h-none">
        <img
          ref={imgRef}
          src={heroImage}
          alt={copy.hero.imageAlt}
          width={1344}
          height={756}
          decoding="async"
          // @ts-expect-error - fetchpriority isn't in this React version's JSX typings yet, but is a valid, supported HTML attribute
          fetchpriority="high"
          className="shp-hero-img h-full w-full object-cover will-change-transform"
          data-testid="hero-image"
        />
        {/* Readability: dark navy on the copy side (right) only + a soft bottom fade into the page. */}
        <div className="absolute inset-0 hidden md:block lg:hidden bg-gradient-to-l from-[#06142e]/95 via-[#06142e]/70 via-50% to-[#06142e]/10 to-90%" />
        <div className="absolute inset-0 hidden lg:block bg-gradient-to-l from-[#06142e]/95 via-[#06142e]/55 via-45% to-transparent to-75%" />
        <div className="absolute inset-0 md:hidden bg-gradient-to-b from-[#06142e]/45 via-transparent via-30% to-[#06142e] to-95%" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#06142e]/80 to-transparent" />
      </div>

      <div className="relative mx-auto flex max-w-7xl flex-col justify-end px-4 pb-44 pt-[66vw] sm:px-6 md:min-h-[min(92vh,820px)] md:justify-center md:pb-48 md:pt-28 lg:pb-52">
        {/* Copy stays on the right in both languages — the van is on the left of the photo. */}
        {/* English lines are longer than Arabic: the column is narrower so the copy stays clear of the van. */}
        <div className={`max-w-2xl ${ar ? 'md:w-[60%] lg:w-[58%]' : 'md:ml-auto md:w-[54%] lg:w-[48%] xl:w-[44%]'}`} dir={copy.dir}>
          <span className="shp-animate-in inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-bold text-white backdrop-blur-sm sm:text-sm">
            <span className="h-2 w-2 rounded-full bg-[#ffcc00] shadow-[0_0_10px_#ffcc00]" aria-hidden="true" />
            {copy.hero.badge}
          </span>
          <h1
            id="hero-title"
            className={`mt-5 font-extrabold leading-[1.2] text-white ${ar ? 'text-[32px] sm:text-[40px] lg:text-[46px] xl:text-[54px]' : 'text-[30px] sm:text-[38px] lg:text-[42px] xl:text-[48px]'}`}
            style={{ textWrap: 'balance' } as CSSProperties}
          >
            <span className="shp-animate-in block" style={{ animationDelay: '0.08s' }}>{copy.hero.titleLine1}</span>
            <span className="shp-animate-in block text-[#4aa3ff]" style={{ animationDelay: '0.18s' }}>{copy.hero.titleLine2}</span>
          </h1>
          <p className="shp-animate-in mt-5 max-w-lg text-base leading-relaxed text-white/80 sm:text-lg" style={{ animationDelay: '0.28s' }}>
            {copy.hero.description}
          </p>
          <div className="shp-animate-in mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap" style={{ animationDelay: '0.38s' }} data-fab-avoid>
            <a
              href="#quote"
              onClick={(e) => onAnchorClick(e, '#journey-origin')}
              className="shp-btn group inline-flex h-[52px] whitespace-nowrap items-center justify-center gap-2 rounded-2xl bg-[#1463ff] px-7 text-[15px] font-extrabold text-white shadow-[0_12px_30px_-10px_rgba(20,99,255,0.8)]"
              data-testid="hero-primary-cta"
            >
              <Calculator size={18} aria-hidden="true" />
              {copy.hero.primaryCta}
            </a>
            <a
              href={CONTACT.whatsappLink}
              target="_blank"
              rel="noopener noreferrer"
              className="shp-btn inline-flex h-[52px] whitespace-nowrap items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-7 text-[15px] font-bold text-white backdrop-blur-sm hover:border-[#25D366]/70 hover:bg-[#25D366]/15"
              data-testid="hero-whatsapp-cta"
            >
              <MessageCircle size={18} aria-hidden="true" />
              {copy.hero.secondaryCta}
            </a>
          </div>
          <ul className="shp-animate-in mt-8 flex flex-wrap gap-x-5 gap-y-2.5 text-[13px] font-semibold text-white/80" style={{ animationDelay: '0.48s' }} data-testid="hero-trust" data-fab-avoid>
            {copy.hero.trust.map((t, i) => {
              const Icon = TRUST_ICONS[i] ?? BadgeCheck
              return (
                <li key={t} className="flex items-center gap-1.5">
                  <Icon size={15} className="text-[#4aa3ff]" aria-hidden="true" />
                  <bdi>{t}</bdi>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </section>
  )
}
