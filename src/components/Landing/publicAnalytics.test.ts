import { describe, expect, it } from 'vitest'
import { isMarketingLocation, safeReferrer, safeMarketingPageLocation, publicShipmentRoute } from './publicAnalytics'

const homepage = new URL('https://shippec.com/')

describe('public analytics route isolation', () => {
  it('allows the marketing homepage and anchor sections', () => {
    expect(isMarketingLocation(homepage)).toBe(true)
    expect(isMarketingLocation(new URL('https://www.shippec.com/#services'))).toBe(true)
  })

  it('does not enable analytics in private, payment, legacy or non-production URLs', () => {
    for (const url of [
      'https://shippec.com/login',
      'https://shippec.com/dashboard',
      'https://shippec.com/account',
      'https://shippec.com/pay/123',
      'https://shippec.com/#/pay/123',
      'https://shippeco.com/',
      'https://preview.shippec.com/',
      'http://localhost/',
      'http://shippec.com/',
    ]) expect(isMarketingLocation(new URL(url))).toBe(false)
  })

  it('preserves only external referral origin, not the path, query, credentials or fragment', () => {
    expect(safeReferrer('https://user:pass@www.google.com/search?q=private#value')).toBe('https://www.google.com/')
    expect(safeReferrer('https://shippec.com/pay/123?token=private')).toBe('')
    expect(safeReferrer('https://shippeco.com/verify-email?token=private')).toBe('')
    expect(safeReferrer('')).toBe('')
    expect(safeReferrer('javascript:alert(1)')).toBe('')
  })
})

describe('campaign attribution and route dimensions', () => {
  it('keeps allowed campaign parameters and removes unrelated values and fragment', () => {
    const url = new URL('https://shippec.com/?gclid=Test_abc-123&utm_source=google&utm_medium=cpc&utm_id=21003163403&utm_campaign=shippec_quote&utm_term=private%20text&email=private%40example.com&phone=555123456#quote')
    expect(safeMarketingPageLocation(url)).toBe('https://shippec.com/?gclid=Test_abc-123&utm_source=google&utm_medium=cpc&utm_campaign=shippec_quote&utm_id=21003163403')
    expect(safeMarketingPageLocation(new URL('https://shippec.com/pay/?gclid=Test_abc'))).toBe('https://shippec.com/')
    expect(safeMarketingPageLocation(new URL('https://shippec.com/?utm_campaign=private%40example.com&gclid=bad%20value'))).toBe('https://shippec.com/')
  })
  it('classifies direction by the shipment countries rather than the phone country', () => {
    expect(publicShipmentRoute('US', 'SA')).toEqual({ origin_country: 'US', destination_country: 'SA', shipment_direction: 'inbound' })
    expect(publicShipmentRoute('SA', 'GB').shipment_direction).toBe('outbound')
    expect(publicShipmentRoute('SA', 'SA').shipment_direction).toBe('domestic')
    expect(publicShipmentRoute('', 'SA').shipment_direction).toBe('unknown')
  })
})
