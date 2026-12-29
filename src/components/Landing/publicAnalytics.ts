export function isMarketingLocation(loc: Pick<Location, 'protocol' | 'hostname' | 'pathname' | 'hash'>) {
  return loc.protocol === 'https:' &&
    (loc.hostname === 'shippec.com' || loc.hostname === 'www.shippec.com') &&
    loc.pathname === '/' && !loc.hash.startsWith('#/')
}

export function safeReferrer(referrer: string) {
  try {
    const url = new URL(referrer)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return ''
    // Never pass private paths, query strings, fragments or credentials.
    if (['shippec.com', 'www.shippec.com', 'shippeco.com', 'www.shippeco.com'].includes(url.hostname)) return ''
    return url.origin + '/'
  } catch {
    return ''
  }
}

 
const PUBLIC_URL = 'https://shippec.com/'
const CLICK_KEYS = ['gclid', 'gbraid', 'wbraid'] as const
const CAMPAIGN_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_content'] as const

// Never forward unrelated query parameters, raw URLs or fragments.
export function safeMarketingPageLocation(location: URL | Location): string {
  if (!isMarketingLocation(location)) return PUBLIC_URL
  const clean = new URL(PUBLIC_URL)
  const params = new URLSearchParams(location.search)
  for (const key of CLICK_KEYS) {
    const value = params.get(key)
    if (value && /^[A-Za-z0-9_-]{1,256}$/.test(value)) clean.searchParams.set(key, value)
  }
  for (const key of CAMPAIGN_KEYS) {
    const value = params.get(key)
    if (value && /^[A-Za-z0-9_-]{1,100}$/.test(value)) clean.searchParams.set(key, value)
  }
  return clean.href
}

export function publicShipmentRoute(origin: string, destination: string) {
  const valid = (value: string) => /^[A-Z]{2}$/.test(value) ? value : 'unknown'
  const from = valid(origin)
  const to = valid(destination)
  const direction = from === 'unknown' || to === 'unknown' ? 'unknown' :
    from === 'SA' && to === 'SA' ? 'domestic' :
    to === 'SA' ? 'inbound' : from === 'SA' ? 'outbound' : 'other'
  return { origin_country: from, destination_country: to, shipment_direction: direction }
}

type PublicEvent = 'quote_cta_click' | 'quote_start' | 'quote_step_completed' |
  'quote_error' | 'quote_request' | 'shipment_request' | 'whatsapp_click' | 'phone_click'

export function trackPublicEvent(name: PublicEvent, props: Record<string, string | number | boolean> = {}) {
  try {
    if (!isMarketingLocation(window.location)) return false
    if (window.localStorage.getItem('shippec.analytics-consent.v1') !== 'accepted') return false
    const w = window as Window & {
      'ga-disable-G-MLJ3MGNXFR'?: boolean
      gtag?: (...args: unknown[]) => void
    }
    if (w['ga-disable-G-MLJ3MGNXFR'] !== false || !w.gtag) return false
    w.gtag('event', name, { ...props, send_to: 'G-MLJ3MGNXFR',
      page_location: safeMarketingPageLocation(window.location),
      page_title: 'SHIPPEC | شيب بيك للخدمات اللوجستية' })
    return true
  } catch {
    // Analytics must not affect a successful customer request or navigation.
    return false
  }
}

export function trackPublicRequest(kind: 'contact' | 'waybill', route: ReturnType<typeof publicShipmentRoute> = publicShipmentRoute('', '')) {
  return trackPublicEvent(kind === 'contact' ? 'quote_request' : 'shipment_request', route)
}
