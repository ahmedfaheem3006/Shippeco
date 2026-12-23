import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { CustomerLoginPage, CustomerRegisterPage, ForgotPasswordPage, ResetPasswordPage } from './CustomerAuthPages'
import { useCustomerAuthStore } from './customerAuthStore'
import { usePublicLang } from '../i18n/publicLang'

const profile = { id: 3, full_name: 'Sara Ahmed', email: 'sara@cust.test', phone: null, email_verified: false, preferred_language: 'ar', linked: false, created_at: '2026-12-22T00:00:00Z' }
const ok = (data: unknown, status = 200) => new Response(JSON.stringify({ success: true, data }), { status })
const fail = (status: number, code: string, details?: unknown) => new Response(JSON.stringify({ success: false, error: { code, message: code, details } }), { status })

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname}{l.search}</div>
}
function renderAt(path: string, el: JSX.Element) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={el} />
        <Route path="/register" element={el} />
        <Route path="/forgot-password" element={el} />
        <Route path="/reset-password" element={el} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('customer auth pages', () => {
  const fetchMock = vi.fn()
  beforeEach(() => {
    localStorage.clear()
    usePublicLang.getState().setLang('ar')
    useCustomerAuthStore.getState().clear()
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it('login: stores the customer session and continues to a safe ?next= account page', async () => {
    fetchMock.mockResolvedValueOnce(ok({ token: 'cust-token', customer: profile }))
    renderAt('/login?next=%2Faccount%2Finvoices', <CustomerLoginPage />)
    fireEvent.change(screen.getByLabelText('البريد الإلكتروني'), { target: { value: 'sara@cust.test' } })
    fireEvent.change(screen.getByLabelText('كلمة المرور'), { target: { value: 'Secret-123' } })
    fireEvent.click(screen.getByTestId('customer-login-submit'))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/account/invoices'))
    expect(useCustomerAuthStore.getState().token).toBe('cust-token')
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toMatch(/\/customer-auth\/login$/)
    expect((init as RequestInit).headers).not.toHaveProperty('Authorization')
  })

  it('login: ignores an unsafe ?next= (no open redirect into the ERP or another site)', async () => {
    fetchMock.mockResolvedValueOnce(ok({ token: 't', customer: profile }))
    renderAt('/login?next=%2F%2Fevil.test', <CustomerLoginPage />)
    fireEvent.change(screen.getByLabelText('البريد الإلكتروني'), { target: { value: 'sara@cust.test' } })
    fireEvent.change(screen.getByLabelText('كلمة المرور'), { target: { value: 'Secret-123' } })
    fireEvent.click(screen.getByTestId('customer-login-submit'))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/account'))
  })

  it('login: wrong password and lockout show clear Arabic messages; nothing is stored', async () => {
    fetchMock.mockResolvedValueOnce(fail(401, 'INVALID_CREDENTIALS')).mockResolvedValueOnce(fail(429, 'ACCOUNT_LOCKED'))
    renderAt('/login', <CustomerLoginPage />)
    fireEvent.change(screen.getByLabelText('البريد الإلكتروني'), { target: { value: 'sara@cust.test' } })
    fireEvent.change(screen.getByLabelText('كلمة المرور'), { target: { value: 'bad' } })
    fireEvent.click(screen.getByTestId('customer-login-submit'))
    expect((await screen.findByTestId('customer-auth-error')).textContent).toBe('البريد الإلكتروني أو كلمة المرور غير صحيحة')
    fireEvent.click(screen.getByTestId('customer-login-submit'))
    await waitFor(() => expect(screen.getByTestId('customer-auth-error').textContent).toContain('15 دقيقة'))
    expect(useCustomerAuthStore.getState().token).toBeNull()
  })

  it('login: the expired-session notice is shown after the session ended', () => {
    renderAt('/login?expired=1', <CustomerLoginPage />)
    expect(screen.getByTestId('customer-auth-error').textContent).toBe('انتهت جلستك، سجّل الدخول مجدداً')
  })

  const fillRegister = (password = 'Secret-123') => {
    fireEvent.change(screen.getByLabelText('الاسم الكامل'), { target: { value: 'Sara Ahmed' } })
    fireEvent.change(screen.getByLabelText('البريد الإلكتروني'), { target: { value: 'sara@cust.test' } })
    fireEvent.change(screen.getByLabelText('كلمة المرور'), { target: { value: password } })
    fireEvent.change(screen.getByLabelText('تأكيد كلمة المرور'), { target: { value: password } })
  }

  it('register: validates before sending; success opens "check your e-mail" without a session', async () => {
    renderAt('/register', <CustomerRegisterPage />)
    fillRegister('short')
    fireEvent.click(screen.getByTestId('customer-register-submit'))
    expect(await screen.findByText('كلمة المرور ضعيفة: 8 أحرف على الأقل مع حروف وأرقام')).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()

    fetchMock.mockResolvedValueOnce(ok({ verification_required: true }, 202))
    fillRegister()
    fireEvent.click(screen.getByTestId('customer-register-submit'))
    const panel = await screen.findByTestId('customer-register-check-email')
    expect(screen.getByRole('heading', { name: 'تحقق من بريدك الإلكتروني' })).toBeTruthy()
    expect(panel.textContent).toContain('إذا كان البريد') // generic: never says whether the e-mail already had an account
    expect(panel.textContent).toContain('sara@cust.test')
    const body = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))
    expect(body).toMatchObject({ full_name: 'Sara Ahmed', email: 'sara@cust.test', password: 'Secret-123', language: 'ar' })
    expect(useCustomerAuthStore.getState().token).toBeNull()
    expect(screen.queryByTestId('where')).toBeNull() // stayed on /register

    // Resend: generic note, then a cooldown that blocks a second click.
    fetchMock.mockResolvedValueOnce(ok({ ok: true, mail_configured: true }))
    fireEvent.click(screen.getByTestId('customer-resend-verification'))
    expect((await screen.findByTestId('customer-resend-note')).textContent).toBe('إذا كان هناك حساب بانتظار التأكيد بهذا البريد فقد أرسلنا رابطاً جديداً.')
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/customer-auth\/resend-verification$/)
    expect(JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body))).toEqual({ email: 'sara@cust.test' })
    expect((screen.getByTestId('customer-resend-verification') as HTMLButtonElement).disabled).toBe(true)
  })

  it('register: sign-up unavailable (no e-mail provider) shows a clear message in English too', async () => {
    usePublicLang.getState().setLang('en')
    fetchMock.mockResolvedValueOnce(fail(503, 'REGISTRATION_UNAVAILABLE'))
    renderAt('/register', <CustomerRegisterPage />)
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Sara Ahmed' } })
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'sara@cust.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Secret-123' } })
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'Secret-123' } })
    fireEvent.click(screen.getByTestId('customer-register-submit'))
    expect((await screen.findByTestId('customer-auth-error')).textContent).toBe('Account sign-up is temporarily unavailable. Contact us on WhatsApp or by phone.')
    expect(screen.queryByTestId('customer-register-check-email')).toBeNull()
  })

  it('login: an unconfirmed e-mail gets no session and offers a new confirmation link', async () => {
    fetchMock.mockResolvedValueOnce(fail(403, 'EMAIL_NOT_VERIFIED')).mockResolvedValueOnce(ok({ ok: true, mail_configured: true }))
    renderAt('/login', <CustomerLoginPage />)
    fireEvent.change(screen.getByLabelText('البريد الإلكتروني'), { target: { value: 'sara@cust.test' } })
    fireEvent.change(screen.getByLabelText('كلمة المرور'), { target: { value: 'Secret-123' } })
    fireEvent.click(screen.getByTestId('customer-login-submit'))
    expect((await screen.findByTestId('customer-auth-error')).textContent).toBe('أكّد بريدك الإلكتروني أولاً — أرسلنا لك رابط التأكيد.')
    expect(screen.getByTestId('customer-login-unverified')).toBeTruthy()
    expect(useCustomerAuthStore.getState().token).toBeNull()
    fireEvent.click(screen.getByTestId('customer-resend-verification'))
    expect(await screen.findByTestId('customer-resend-note')).toBeTruthy()
    expect(JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body))).toEqual({ email: 'sara@cust.test' })
  })

  it('forgot password: tells the truth when e-mail delivery is not configured', async () => {
    fetchMock.mockResolvedValueOnce(ok({ ok: true, mail_configured: false }))
    renderAt('/forgot-password', <ForgotPasswordPage />)
    fireEvent.change(screen.getByLabelText('البريد الإلكتروني'), { target: { value: 'sara@cust.test' } })
    fireEvent.click(screen.getByTestId('customer-forgot-submit'))
    expect((await screen.findByTestId('forgot-done')).textContent).toContain('إرسال البريد غير متاح حالياً')
  })

  it('reset password: a used / expired link is reported, a valid one ends the local session', async () => {
    useCustomerAuthStore.getState().setSession('old', profile as never)
    fetchMock.mockResolvedValueOnce(fail(400, 'TOKEN_INVALID')).mockResolvedValueOnce(ok({ ok: true }))
    renderAt('/reset-password?token=abc', <ResetPasswordPage />)
    fireEvent.change(screen.getByLabelText('كلمة المرور الجديدة'), { target: { value: 'Newpass-123' } })
    fireEvent.change(screen.getByLabelText('تأكيد كلمة المرور'), { target: { value: 'Newpass-123' } })
    fireEvent.click(screen.getByTestId('customer-reset-submit'))
    expect((await screen.findByTestId('customer-auth-error')).textContent).toBe('الرابط غير صالح أو منتهي الصلاحية أو سبق استخدامه')
    fireEvent.click(screen.getByTestId('customer-reset-submit'))
    expect(await screen.findByTestId('reset-done')).toBeTruthy()
    expect(useCustomerAuthStore.getState().token).toBeNull()
  })

  it('login and register use the shared authentication design (staff look) without any staff link', () => {
    for (const [path, el, testId] of [['/login', <CustomerLoginPage />, 'customer-login-page'], ['/register', <CustomerRegisterPage />, 'customer-register-page']] as const) {
      const { unmount } = renderAt(path, el)
      const root = screen.getByTestId(testId)
      expect(root.hasAttribute('data-auth-layout')).toBe(true)
      expect(root.getAttribute('dir')).toBe('rtl')
      expect(screen.getByTestId('auth-brand-panel')).toBeTruthy()
      expect(screen.getByTestId('auth-lang-toggle').textContent).toContain('English')
      expect(root.querySelector('a[href*="emploginid"]')).toBeNull()
      expect(root.textContent).not.toContain('الموظفين')
      unmount()
    }
  })

  it('login links to register and forgot password; register links back to login (keeping a safe ?next=)', () => {
    const { unmount } = renderAt('/login?next=%2Faccount%2Finvoices', <CustomerLoginPage />)
    expect(screen.getByTestId('customer-register-link').getAttribute('href')).toBe('/register?next=%2Faccount%2Finvoices')
    expect(screen.getByTestId('customer-forgot-link').getAttribute('href')).toBe('/forgot-password')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('مرحباً بعودتك')
    unmount()
    renderAt('/register', <CustomerRegisterPage />)
    expect(screen.getByTestId('customer-login-link').getAttribute('href')).toBe('/login')
  })

  it('English: the whole page switches to LTR with translated labels', () => {
    usePublicLang.getState().setLang('en')
    renderAt('/register', <CustomerRegisterPage />)
    expect(screen.getByTestId('customer-register-page').getAttribute('dir')).toBe('ltr')
    for (const l of ['Full name', 'E-mail', 'Mobile number (optional)', 'Password', 'Confirm password']) expect(screen.getByLabelText(l)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Create an account')
    expect(screen.getByTestId('customer-register-submit').textContent).toBe('Create account')
  })
})
