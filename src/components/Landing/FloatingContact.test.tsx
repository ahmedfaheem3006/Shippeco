import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LandingFloatingContact } from './FloatingContact'
import { usePublicLang } from '../../i18n/publicLang'
import { CONTACT } from '../../content/landingPageContent'

const rect = (top: number, left: number, width: number, height: number) =>
  ({ top, left, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect

const hiddenState = () => screen.getByTestId('landing-fab').getAttribute('data-hidden')

describe('landing floating quick-contact bar', () => {
  beforeEach(() => { localStorage.clear(); usePublicLang.getState().setLang('ar') })
  afterEach(cleanup)

  it('WhatsApp, call and calculate use the verified company contacts (Arabic and English)', async () => {
    render(<LandingFloatingContact />)
    const wa = screen.getByTestId('landing-fab-whatsapp')
    expect(wa.getAttribute('href')).toBe(CONTACT.whatsappLink)
    expect(wa.getAttribute('target')).toBe('_blank')
    expect(wa.textContent).toBe('واتساب')
    expect(screen.getByTestId('landing-fab-call').getAttribute('href')).toBe(`tel:${CONTACT.phone}`)
    expect(screen.getByTestId('landing-fab-call').textContent).toBe('اتصال')
    expect(screen.getByTestId('landing-fab-calculate').getAttribute('href')).toBe('#quote')
    expect(screen.getByTestId('landing-fab-calculate').textContent).toBe('احسب السعر')
    expect(screen.getByRole('navigation', { name: 'تواصل سريع' })).toBeTruthy()

    act(() => usePublicLang.getState().setLang('en'))
    expect(await screen.findByText('WhatsApp')).toBeTruthy()
    expect(screen.getByText('Call')).toBeTruthy()
    expect(screen.getByText('Calculate price')).toBeTruthy()
    expect(screen.getByTestId('landing-fab-call').getAttribute('aria-label')).toBe(`Call us on ${CONTACT.phoneDisplay}`)
  })

  it('is shown when nothing is underneath, and steps aside while a field has focus', async () => {
    render(<><input aria-label="field" /><LandingFloatingContact /></>)
    await waitFor(() => expect(hiddenState()).toBe('false'))
    act(() => screen.getByLabelText('field').focus())
    await waitFor(() => expect(hiddenState()).toBe('true'))
    act(() => screen.getByLabelText('field').blur())
    await waitFor(() => expect(hiddenState()).toBe('false'))
  })

  it('never covers the calculator / forms: hides while a marked region is under it', async () => {
    render(<><div data-testid="calc" data-fab-avoid /><LandingFloatingContact /></>)
    const calc = screen.getByTestId('calc')
    const slot = screen.getByTestId('landing-fab-slot')
    slot.getBoundingClientRect = () => rect(820, 24, 380, 64)
    calc.getBoundingClientRect = () => rect(600, 0, 900, 500) // under the bar
    act(() => { window.dispatchEvent(new Event('scroll')) })
    await waitFor(() => expect(hiddenState()).toBe('true'))
    calc.getBoundingClientRect = () => rect(-900, 0, 900, 500) // scrolled past
    act(() => { window.dispatchEvent(new Event('scroll')) })
    await waitFor(() => expect(hiddenState()).toBe('false'))
  })

  it('hides while the mobile menu is open', async () => {
    render(<><button data-testid="landing-menu-toggle" aria-expanded="true" /><LandingFloatingContact /></>)
    await waitFor(() => expect(hiddenState()).toBe('true'))
    act(() => { screen.getByTestId('landing-menu-toggle').setAttribute('aria-expanded', 'false') })
    fireEvent.click(document.body)
    await waitFor(() => expect(hiddenState()).toBe('false'))
  })
})
