import { useEffect, useRef, useState } from 'react'
import { isMarketingLocation, safeReferrer, safeMarketingPageLocation, trackPublicEvent } from './publicAnalytics'

// Analytics is intentionally restricted to the public marketing homepage.
// Do not put this tag in index.html or App.tsx: the ERP, customer area,
// shipment/payment/verification URLs and user-entered form data are private.
const ID = 'G-MLJ3MGNXFR'
const CONSENT_KEY = 'shippec.analytics-consent.v1'
const SCRIPT_ID = 'shippec-public-ga4'
const DISABLE_KEY = 'ga-disable-G-MLJ3MGNXFR'
const PAGE_TITLE = 'SHIPPEC | شيب بيك للخدمات اللوجستية'
type Choice = 'accepted' | 'declined'
type AnalyticsWindow = Window & {
  dataLayer?: unknown[]
  gtag?: (...args: unknown[]) => void
  [DISABLE_KEY]?: boolean
}

const adConsent = {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
} as const

function readChoice(): Choice | null {
  try {
    const value = window.localStorage.getItem(CONSENT_KEY)
    return value === 'accepted' || value === 'declined' ? value : null
  } catch {
    return null
  }
}

function saveChoice(choice: Choice) {
  try {
    window.localStorage.setItem(CONSENT_KEY, choice)
  } catch {
    // Storage can be unavailable. Keep the user's choice for this visit.
  }
}

function clearAnalyticsCookies() {
  // Only delete cookies belonging to this Analytics destination.
  for (const name of ['_ga', '_ga_MLJ3MGNXFR']) {
    document.cookie = name + '=; Max-Age=0; Path=/; Secure; SameSite=Lax'
    document.cookie = name + '=; Max-Age=0; Path=/; Domain=shippec.com; Secure; SameSite=Lax'
  }
}

function disableAnalytics() {
  const w = window as AnalyticsWindow
  w[DISABLE_KEY] = true
}

function startAnalytics(sendPageView: boolean) {
  const w = window as AnalyticsWindow
  if (!isMarketingLocation(w.location)) return
  w[DISABLE_KEY] = false
  const page = {
    page_location: safeMarketingPageLocation(window.location),
    page_title: PAGE_TITLE,
    page_referrer: safeReferrer(document.referrer),
  }

  if (!document.getElementById(SCRIPT_ID)) {
    const layer = w.dataLayer || []
    w.dataLayer = layer
    if (!w.gtag) {
      w.gtag = function () {
        // Keep the documented Google tag queue format.
        // eslint-disable-next-line prefer-rest-params -- gtag's documented queue uses Arguments objects.
        layer.push(arguments)
      }
    }
    w.gtag('consent', 'default', { ...adConsent, analytics_storage: 'denied' })
    w.gtag('consent', 'update', { ...adConsent, analytics_storage: 'granted' })
    w.gtag('js', new Date())
    w.gtag('config', ID, {
      ...page,
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    })
    const script = document.createElement('script')
    script.id = SCRIPT_ID
    script.async = true
    script.referrerPolicy = 'no-referrer'
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID
    document.head.appendChild(script)
  } else {
    w.gtag?.('consent', 'update', { ...adConsent, analytics_storage: 'granted' })
  }

  // The GA4 stream must have enhanced measurement switched off; in particular
  // history-based pageviews are independent of send_page_view:false.
  // We send one manually, never a raw location, user_id, form field or AWB.
  if (sendPageView) {
    w.gtag?.('event', 'page_view', { ...page, send_to: ID })
  }
}

export function LandingAnalytics({ lang }: { lang: string }) {
  const [eligible] = useState(() => typeof window !== 'undefined' && isMarketingLocation(window.location))
  const [choice, setChoice] = useState<Choice | null>(() => eligible ? readChoice() : null)
  const [showSettings, setShowSettings] = useState(false)
  const sent = useRef(false)
  const ar = lang === 'ar'

  useEffect(() => {
    if (eligible && choice !== 'accepted') disableAnalytics()
  }, [eligible, choice])

  useEffect(() => {
    if (!eligible || choice !== 'accepted') return

    // Stop collection before a click navigates into any non-marketing URL.
    // A popstate handler is registered before loading the tag; cleanup covers
    // React Router route changes as well. This does not change navigation.
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return
      const link = event.target.closest<HTMLAnchorElement>('a[href]')
      if (link && event.button === 0 && isMarketingLocation(window.location)) {
        const w = window as AnalyticsWindow
        if (readChoice() === 'accepted' && !w[DISABLE_KEY]) {
          try {
            const url = new URL(link.href, window.location.href)
            const name = url.protocol === 'tel:' ? 'phone_click' :
              url.protocol === 'https:' && ['wa.me', 'api.whatsapp.com', 'web.whatsapp.com'].includes(url.hostname)
                ? 'whatsapp_click' :
                url.origin === window.location.origin && url.pathname === '/' && url.hash === '#quote'
                  ? 'quote_cta_click' : null
            const position = link.closest('[data-testid="landing-fab"]') ? 'floating' :
              link.closest('[data-testid="landing-hero"]') ? 'hero' :
              link.closest('[data-testid="calculator-side-card"]') ? 'calculator_side' :
              link.closest('[data-testid="landing-header"]') ? 'header' :
              link.closest('#visit') ? 'visit' :
              link.closest('footer') ? 'footer' :
              name === 'quote_cta_click' ? 'page_cta' : 'other'
            if (name) trackPublicEvent(name, { cta_position: position })
          } catch {
            // Analytics must never interrupt navigation.
          }
        }
      }
      if (!link || link.target === '_blank' || link.hasAttribute('download') ||
          event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      try {
        const next = new URL(link.href, window.location.href)
        if (next.origin === window.location.origin && !isMarketingLocation(next)) disableAnalytics()
      } catch {
        // No navigation change is necessary for an invalid URL.
      }
    }
    const onLocation = () => {
      if (!isMarketingLocation(window.location)) disableAnalytics()
    }
    document.addEventListener('click', onClick, true)
    window.addEventListener('popstate', onLocation)
    window.addEventListener('hashchange', onLocation)
    startAnalytics(!sent.current)
    sent.current = true
    return () => {
      disableAnalytics()
      document.removeEventListener('click', onClick, true)
      window.removeEventListener('popstate', onLocation)
      window.removeEventListener('hashchange', onLocation)
    }
  }, [eligible, choice])

  function choose(next: Choice) {
    if (next === 'declined') {
      disableAnalytics()
      const w = window as AnalyticsWindow
      w.gtag?.('consent', 'update', { ...adConsent, analytics_storage: 'denied' })
      clearAnalyticsCookies()
    }
    saveChoice(next)
    setChoice(next)
    setShowSettings(false)
  }

  if (!eligible) return null
  const open = choice === null || showSettings
  return (
    <>
      <div className="bg-slate-950 px-5 pb-4 text-center text-xs text-slate-400">
        <button type="button" className="underline underline-offset-4 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4" onClick={() => setShowSettings(true)}>
          {ar ? 'إعدادات الخصوصية' : 'Privacy preferences'}
        </button>
      </div>
      {open && (
        <aside aria-label={ar ? 'خيارات التحليلات' : 'Analytics preferences'}
          className="fixed inset-x-4 bottom-20 z-[60] rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl sm:inset-x-auto sm:start-5 sm:bottom-5 sm:w-96">
          <h2 className="text-sm font-bold">{ar ? 'خصوصيتك تهمنا' : 'Your privacy matters'}</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            {ar ? 'نستخدم Google Analytics اختياريًا لفهم زيارات الموقع العام وتحسينه. يمكنك الرفض أو تغيير اختيارك في أي وقت.'
              : 'Optional Google Analytics helps us understand visits to our public website. Decline or change your preference at any time.'}
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold focus-visible:outline focus-visible:outline-2" onClick={() => choose('declined')}>
              {ar ? 'رفض' : 'Decline'}
            </button>
            <button type="button" className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold focus-visible:outline focus-visible:outline-2" onClick={() => choose('accepted')}>
              {ar ? 'قبول' : 'Accept'}
            </button>
          </div>
        </aside>
      )}
    </>
  )
}
