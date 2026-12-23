/** DHL Express's public tracking page for one waybill (Saudi site, chosen language). */
export function dhlTrackingUrl(awb: string, lang: 'ar' | 'en') {
  return `https://www.dhl.com/sa-${lang}/home/tracking/tracking-express.html?submit=1&tracking-id=${encodeURIComponent(awb)}`
}
