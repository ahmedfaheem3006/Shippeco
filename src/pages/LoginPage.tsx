import { useLoginPage } from '../hooks/useLoginPage'
import { Lock, User, Phone, Mail, Package, Shield, ArrowRight, Sparkles } from 'lucide-react'
import { useEffect } from 'react'
import {
  AuthAltLine,
  AuthFeedback,
  AuthField,
  AuthFootnote,
  AuthFormHeader,
  AuthLayout,
  AuthNotice,
  AuthPasswordField,
  AuthSubmitButton,
  type AuthBrandContent,
} from '../components/Auth/AuthLayout'

/** Branding of the staff entrance (the approved authentication design). */
const STAFF_BRAND: AuthBrandContent = {
  platform: 'Shipping Management Platform',
  headline: ['أدِر شحناتك', 'بذكاء وكفاءة'],
  description: 'منصة متكاملة لإدارة الشحن والفوترة والتحصيل — كل ما تحتاجه في مكان واحد',
  features: [
    { icon: Package, title: 'إدارة الشحنات', desc: 'تتبع وإدارة كل شحناتك مع DHL وشركات الشحن' },
    { icon: Shield, title: 'تحصيل آمن', desc: 'روابط دفع Paymob ومتابعة التحصيل لحظياً' },
    { icon: Sparkles, title: 'تقارير ذكية', desc: 'تحليل الأرباح والمصروفات بدقة وشفافية' },
  ],
  mobileSubtitle: 'منصة إدارة الشحن والفوترة',
  footer: '© 2026 ShipPec',
}

/** /emploginid — private staff entrance (the ERP). Customers sign in at /login. */
export function LoginPage() {
  const lg = useLoginPage()

  // Private staff entrance: never indexed (the server also sends X-Robots-Tag).
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    meta.setAttribute('data-staff-login', '')
    document.head.appendChild(meta)
    const prevTitle = document.title
    document.title = 'SHIPPEC ERP'
    return () => {
      meta.remove()
      document.title = prevTitle
    }
  }, [])

  const succeeded = !!lg.error && (lg.error.includes('بنجاح') || lg.error.includes('success'))

  return (
    <AuthLayout dir="rtl" brand={STAFF_BRAND} testId="staff-login-page">
      <AuthFormHeader
        icon={lg.isRegister ? User : Lock}
        title={lg.isRegister ? 'إنشاء حساب جديد' : 'مرحباً بعودتك'}
        subtitle={lg.isRegister ? 'أدخل بياناتك للانضمام لمنصة ShipPec' : 'سجّل دخولك للوصول إلى لوحة التحكم'}
      />

      <div className="space-y-4">
        {lg.isRegister && (
          <>
            <AuthField label="الاسم الكامل" id="staff-name" icon={User} className="animate-in slide-in-from-top-2 duration-300">
              {(f) => (
                <input id={f.id} className={f.inputClass()} value={lg.name} onChange={(e) => lg.setName(e.target.value)} placeholder="محمد أحمد" disabled={lg.loading} />
              )}
            </AuthField>
            <AuthField
              label={<>رقم الهاتف <span className="text-gray-400">(اختياري)</span></>}
              id="staff-phone"
              icon={Phone}
              className="animate-in slide-in-from-top-2 duration-300"
              style={{ animationDelay: '50ms' }}
            >
              {(f) => (
                <input id={f.id} className={f.inputClass({ ltrText: true })} value={lg.phone} onChange={(e) => lg.setPhone(e.target.value)} placeholder="966501234567" dir="ltr" disabled={lg.loading} />
              )}
            </AuthField>
          </>
        )}

        <AuthField label="البريد الإلكتروني" id="staff-email" icon={Mail}>
          {(f) => (
            <input
              id={f.id}
              className={f.inputClass({ ltrText: true })}
              value={lg.username}
              onChange={(e) => lg.setUsername(e.target.value)}
              placeholder="email@example.com"
              dir="ltr"
              type="email"
              disabled={lg.loading}
              autoComplete="email"
            />
          )}
        </AuthField>

        <AuthPasswordField
          label="كلمة المرور"
          id="staff-password"
          icon={Lock}
          value={lg.password}
          onValueChange={lg.setPassword}
          placeholder="••••••••"
          disabled={lg.loading}
          autoComplete={lg.isRegister ? 'new-password' : 'current-password'}
          showLabel="إظهار كلمة المرور"
          hideLabel="إخفاء كلمة المرور"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !lg.isRegister) void lg.login()
          }}
        />

        {lg.isRegister && (
          <AuthPasswordField
            label="تأكيد كلمة المرور"
            id="staff-confirm"
            icon={Lock}
            value={lg.confirmPassword}
            onValueChange={lg.setConfirmPassword}
            placeholder="••••••••"
            disabled={lg.loading}
            autoComplete="new-password"
            showLabel="إظهار كلمة المرور"
            hideLabel="إخفاء كلمة المرور"
            fieldClassName="animate-in slide-in-from-top-2 duration-300"
            fieldStyle={{ animationDelay: '100ms' }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void lg.register()
            }}
          />
        )}

        <AuthSubmitButton
          type="button"
          testId="staff-login-submit"
          busy={lg.loading}
          busyLabel="جاري التنفيذ..."
          disabled={!lg.canLogin}
          icon={lg.isRegister ? ArrowRight : Lock}
          iconClassName={lg.isRegister ? 'rotate-180' : undefined}
          onClick={() => void (lg.isRegister ? lg.register() : lg.login())}
        >
          {lg.isRegister ? 'إنشاء الحساب' : 'تسجيل الدخول'}
        </AuthSubmitButton>

        {/* Staff accounts are created by an administrator — there is no self-registration here. */}
        <AuthAltLine testId="staff-login-no-register">حسابات الموظفين يُنشئها مدير النظام من «إدارة المستخدمين».</AuthAltLine>
      </div>

      {lg.error && <AuthFeedback tone={succeeded ? 'success' : 'error'}>{lg.error}</AuthFeedback>}

      {lg.error?.includes('المراجعة') && (
        <AuthNotice icon={Shield} title="بانتظار الموافقة">
          تم إرسال طلبك للمدير. ستتلقى إشعاراً عند الموافقة على حسابك. يمكنك المحاولة مرة أخرى لاحقاً.
        </AuthNotice>
      )}

      <AuthFootnote>بتسجيل دخولك، أنت توافق على سياسة الاستخدام والخصوصية</AuthFootnote>
    </AuthLayout>
  )
}
