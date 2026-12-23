import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Lock, Mail, Package } from 'lucide-react'
import { AuthFeedback, AuthField, AuthFormHeader, AuthLayout, AuthPasswordField, AuthSubmitButton, type AuthBrandContent, type AuthDir } from './AuthLayout'

afterEach(cleanup)

const brand: AuthBrandContent = {
  platform: 'Platform line',
  headline: ['Line one', 'Line two'],
  description: 'Description',
  features: [{ icon: Package, title: 'Feature', desc: 'Feature text' }],
  mobileSubtitle: 'Mobile subtitle',
  footer: '© 2026 ShipPec',
}

function Page({ dir, topBar }: { dir: AuthDir; topBar?: React.ReactNode }) {
  return (
    <AuthLayout dir={dir} brand={brand} topBar={topBar} testId="page">
      <AuthFormHeader icon={Lock} title="Title" subtitle="Subtitle" />
      <AuthField label="E-mail" id="em" icon={Mail} error={undefined}>
        {(f) => <input id={f.id} type="email" dir="ltr" className={f.inputClass({ ltrText: true })} />}
      </AuthField>
      <AuthPasswordField label="Password" id="pw" icon={Lock} value="" onValueChange={() => {}} showLabel="Show password" hideLabel="Hide password" />
    </AuthLayout>
  )
}

describe('AuthLayout (shared authentication design, presentation only)', () => {
  it('RTL uses the staff page classes: icon on the right, eye button on the left', () => {
    render(<Page dir="rtl" />)
    expect(screen.getByTestId('page').getAttribute('dir')).toBe('rtl')
    expect(screen.getByTestId('page').hasAttribute('data-auth-layout')).toBe(true)
    expect(screen.getByLabelText('E-mail').className).toContain('pl-4 pr-12')
    expect(screen.getByLabelText('Password').className).toContain('pl-12 pr-12')
    expect(screen.getByRole('button', { name: 'Show password' }).className).toContain('left-0 pl-4')
    expect(screen.getByRole('heading', { level: 1, name: 'Title' }).parentElement!.className).toContain('lg:text-right')
  })

  it('LTR mirrors the icons and alignment', () => {
    render(<Page dir="ltr" />)
    expect(screen.getByTestId('page').getAttribute('dir')).toBe('ltr')
    expect(screen.getByLabelText('E-mail').className).toContain('pl-12 pr-4')
    expect(screen.getByRole('button', { name: 'Show password' }).className).toContain('right-0 pr-4')
    expect(screen.getByRole('heading', { level: 1, name: 'Title' }).parentElement!.className).toContain('lg:text-left')
  })

  it('brand panel + phone header show the page content; the top bar only when given', () => {
    const { rerender } = render(<Page dir="rtl" />)
    expect(screen.getByTestId('auth-brand-headline').textContent).toBe('Line oneLine two')
    expect(screen.getByText('Mobile subtitle')).toBeTruthy()
    expect(screen.queryByTestId('auth-top-bar')).toBeNull()
    rerender(<Page dir="rtl" topBar={<a href="/">Home</a>} />)
    expect(screen.getByTestId('auth-top-bar').textContent).toBe('Home')
  })

  it('the password eye button toggles visibility and says so', () => {
    render(<Page dir="rtl" />)
    const input = screen.getByLabelText('Password') as HTMLInputElement
    expect(input.type).toBe('password')
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(input.type).toBe('text')
    expect(screen.getByRole('button', { name: 'Hide password' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('field errors are linked to the input and announced', () => {
    render(
      <AuthLayout dir="rtl" brand={brand}>
        <AuthField label="Name" id="nm" icon={Mail} error="Required">
          {(f) => <input id={f.id} aria-invalid={f.invalid || undefined} aria-describedby={f.describedBy} className={f.inputClass()} />}
        </AuthField>
      </AuthLayout>,
    )
    const input = screen.getByLabelText('Name')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.getAttribute('aria-describedby')).toBe('nm-error')
    expect(screen.getByRole('alert').textContent).toBe('Required')
  })

  it('submit button: busy label, disabled while busy (no second submit)', () => {
    const onClick = vi.fn()
    const { rerender } = render(<AuthSubmitButton busy={false} busyLabel="Working…" icon={Lock} type="button" onClick={onClick} testId="go">Sign in</AuthSubmitButton>)
    fireEvent.click(screen.getByTestId('go'))
    expect(onClick).toHaveBeenCalledTimes(1)
    rerender(<AuthSubmitButton busy busyLabel="Working…" icon={Lock} type="button" onClick={onClick} testId="go">Sign in</AuthSubmitButton>)
    expect((screen.getByTestId('go') as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByTestId('go').textContent).toBe('Working…')
    fireEvent.click(screen.getByTestId('go'))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('feedback: errors are alerts, successes are status messages', () => {
    render(<><AuthFeedback tone="error" testId="e">Bad</AuthFeedback><AuthFeedback tone="success" testId="s">Good</AuthFeedback></>)
    expect(screen.getByTestId('e').getAttribute('role')).toBe('alert')
    expect(screen.getByTestId('e').textContent).toBe('Bad')
    expect(screen.getByTestId('s').getAttribute('role')).toBe('status')
  })
})
