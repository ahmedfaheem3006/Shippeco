import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { LandingHero } from './Hero'
import { LandingHeader } from './Header'
import { LandingTrackingSection } from './TrackingSection'
import { dhlTrackingUrl } from './dhlTracking'
import { usePublicLang } from '../../i18n/publicLang'
import { CONTACT, COMPANY } from '../../content/landingPageContent'

describe('landing hero + navbar', () => {
  beforeEach(() => { localStorage.clear(); usePublicLang.getState().setLang('ar') })
  afterEach(cleanup)

  it('Arabic hero copy, real contact data, and an LCP image that is never lazy-loaded', () => {
    render(<LandingHero />)
    expect(screen.getByText('شحن سريع وموثوق • DHL Express')).toBeTruthy()
    expect(screen.getByText('شحن دولي من وإلى')).toBeTruthy()
    expect(screen.getByText('السعودية بأسعار تنافسية')).toBeTruthy()
    expect(screen.getByText(`شركة سعودية مسجلة · س.ت. ${COMPANY.commercialRegister}`)).toBeTruthy()
    expect(screen.getByTestId('hero-whatsapp-cta').getAttribute('href')).toBe(CONTACT.whatsappLink)
    expect(screen.getByTestId('hero-primary-cta').getAttribute('href')).toBe('#quote')
    const img = screen.getByTestId('hero-image')
    expect(img.getAttribute('loading')).toBeNull()
    expect(img.getAttribute('fetchpriority')).toBe('high')
    expect(img.getAttribute('src')).toContain('shippec')
    expect(img.getAttribute('width')).toBe('1344')
  })

  it('title: exactly two line spans sharing one size class; WhatsApp CTA keeps its link and uses the green style', () => {
    render(<LandingHero />)
    const h1 = screen.getByTestId('hero-title')
    expect(h1.className).toContain('shp-hero-title')
    expect(h1.getAttribute('data-lang')).toBe('ar')
    const lines = h1.querySelectorAll(':scope > span')
    expect(lines.length).toBe(2)
    // One font size for the whole title: no size classes on either line.
    for (const line of Array.from(lines)) expect(line.className).not.toMatch(/text-\[\d|text-(xs|sm|base|lg|xl|\dxl)\b/)
    expect(lines[0].textContent).toBe('شحن دولي من وإلى')
    expect(lines[1].textContent).toBe('السعودية بأسعار تنافسية')
    expect(lines[1].className).toContain('text-[#4aa3ff]')
    const wa = screen.getByTestId('hero-whatsapp-cta')
    expect(wa.getAttribute('href')).toBe(CONTACT.whatsappLink)
    expect(wa.getAttribute('target')).toBe('_blank')
    expect(wa.getAttribute('rel')).toBe('noopener noreferrer')
    expect(wa.className).toContain('shp-wa')
    expect(wa.querySelector('svg.shp-wa-icon')?.getAttribute('aria-hidden')).toBe('true')
    expect(wa.textContent).toBe('كلّمنا على واتساب')
  })

  it('switches to English without a reload', async () => {
    render(<><LandingHeader /><LandingHero /></>)
    fireEvent.click(screen.getByTestId('landing-lang-toggle'))
    expect(await screen.findByText('Ship to and from Saudi Arabia')).toBeTruthy()
    expect(screen.getByText('at competitive rates')).toBeTruthy()
    expect(screen.getByText('Shipping price')).toBeTruthy()
    expect(localStorage.getItem('shippec_lang')).toBe('en')
  })

  it('navbar: the five sections, customer controls, and no staff (ERP) login anywhere', () => {
    const { container } = render(<LandingHeader />)
    for (const label of ['سعر الشحن', 'لماذا شيب بيك', 'الخدمات', 'التتبع', 'الأسئلة']) expect(screen.getAllByText(label).length).toBeGreaterThan(0)
    expect(screen.getByTestId('nav-customer-login').getAttribute('href')).toBe('/login')
    expect(container.innerHTML).not.toMatch(/emploginid|dashboard/)
  })

  it('mobile menu opens and closes with Escape', async () => {
    render(<LandingHeader />)
    fireEvent.click(screen.getByTestId('landing-menu-toggle'))
    expect(document.getElementById('landing-mobile-nav')).toBeTruthy()
    await act(async () => { fireEvent.keyDown(document, { key: 'Escape' }) })
    expect(document.getElementById('landing-mobile-nav')).toBeNull()
  })

  it('tracking hands a valid AWB to the official DHL page and rejects junk', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    render(<LandingTrackingSection />)
    fireEvent.change(screen.getByTestId('landing-awb-input'), { target: { value: 'abc' } })
    fireEvent.click(screen.getByTestId('landing-awb-submit'))
    expect(screen.getByRole('alert').textContent).toContain('رقم بوليصة صحيحًا')
    expect(open).not.toHaveBeenCalled()
    fireEvent.change(screen.getByTestId('landing-awb-input'), { target: { value: '0012 345 6789' } })
    fireEvent.click(screen.getByTestId('landing-awb-submit'))
    expect(open).toHaveBeenCalledWith(dhlTrackingUrl('00123456789', 'ar'), '_blank', 'noopener,noreferrer')
    expect(dhlTrackingUrl('00123456789', 'ar')).toBe('https://www.dhl.com/sa-ar/home/tracking/tracking-express.html?submit=1&tracking-id=00123456789')
    open.mockRestore()
  })
})
