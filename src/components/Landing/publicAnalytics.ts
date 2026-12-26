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

 
export function trackPublicRequest(kind: 'contact' | 'waybill') {
  try {
    if (!isMarketingLocation(window.location)) return
    if (window.localStorage.getItem('shippec.analytics-consent.v1') !== 'accepted') return
    const w = window as Window & {
      'ga-disable-G-MLJ3MGNXFR'?: boolean
      gtag?: (...args: unknown[]) => void
    }
    if (w['ga-disable-G-MLJ3MGNXFR'] !== false) return
    w.gtag?.('event', kind === 'contact' ? 'quote_request' : 'shipment_request', {
      send_to: 'G-MLJ3MGNXFR',
      page_location: 'https://shippec.com/',
      page_title: 'SHIPPEC | شيب بيك للخدمات اللوجستية',
    })
  } catch {
    // Analytics must not affect a successful customer request.
  }
}
