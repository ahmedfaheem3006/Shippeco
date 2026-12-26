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
