import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CustomerMenu } from './CustomerMenu'
import { useCustomerAuthStore, type CustomerProfile } from './customerAuthStore'
import { NavigationBridgeContext } from './routerSafeContext'
import { usePublicLang } from '../i18n/publicLang'

const customer: CustomerProfile = {
  id: 7, full_name: 'Sara Ahmed', email: 'sara@cust.test', phone: null, email_verified: true,
  preferred_language: 'ar', linked: true, created_at: '2026-12-01T00:00:00Z',
}

describe('CustomerMenu (public navbar)', () => {
  const navigate = vi.fn()
  beforeEach(() => {
    localStorage.clear()
    usePublicLang.getState().setLang('ar')
    useCustomerAuthStore.getState().clear()
    navigate.mockReset()
    // /customer/me refresh: keep the profile as is.
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: true, data: customer }), { status: 200 })))
  })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  const renderMenu = () => render(
    <NavigationBridgeContext.Provider value={navigate}>
      <CustomerMenu />
    </NavigationBridgeContext.Provider>
  )

  it('signed out: shows تسجيل الدخول and إنشاء حساب — and never the staff login', () => {
    const { container } = renderMenu()
    expect(screen.getByTestId('nav-customer-login').getAttribute('href')).toBe('/login')
    expect(screen.getByTestId('nav-customer-register').getAttribute('href')).toBe('/register')
    expect(screen.getByText('تسجيل الدخول')).toBeTruthy()
    expect(screen.getByText('إنشاء حساب')).toBeTruthy()
    expect(container.innerHTML).not.toContain('emploginid')
  })

  it('updates immediately on login, profile change and logout — no page refresh', async () => {
    renderMenu()
    await act(async () => { useCustomerAuthStore.getState().setSession('tok', customer) })
    expect(screen.queryByTestId('nav-customer-login')).toBeNull()
    expect(screen.getByTestId('customer-menu-name').textContent).toBe('Sara')

    fireEvent.click(screen.getByTestId('customer-menu-button'))
    for (const label of ['حسابي', 'شحناتي', 'فواتيري', 'إعدادات الحساب', 'تسجيل الخروج']) expect(screen.getByText(label)).toBeTruthy()

    await act(async () => { useCustomerAuthStore.getState().setCustomer({ ...customer, full_name: 'Mona Ali' }) })
    expect(screen.getByTestId('customer-menu-name').textContent).toBe('Mona')

    fireEvent.click(screen.getByTestId('customer-logout'))
    expect(useCustomerAuthStore.getState().token).toBeNull()
    expect(localStorage.getItem('shippec_customer_token')).toBeNull()
    expect(navigate).toHaveBeenCalledWith('/', { replace: true })
    expect(screen.getByTestId('nav-customer-login')).toBeTruthy()
  })

  it('English labels when the public site is switched to English', async () => {
    await act(async () => { usePublicLang.getState().setLang('en') })
    renderMenu()
    expect(screen.getByText('Sign in')).toBeTruthy()
    expect(screen.getByText('Create an account')).toBeTruthy()
  })
})
