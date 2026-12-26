import { describe, expect, it } from 'vitest'
import { isMarketingLocation, safeReferrer } from './publicAnalytics'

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
