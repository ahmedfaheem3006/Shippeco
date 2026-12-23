import { Link } from 'react-router-dom'
import { ShieldOff } from 'lucide-react'

/** Shown inside the ERP when the signed-in staff member lacks the page's permission. */
export function AccessDenied({ message }: { message?: string }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center p-6" data-testid="access-denied" dir="rtl">
      <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-red-50 text-red-600">
          <ShieldOff className="h-7 w-7" aria-hidden />
        </span>
        <h1 className="mt-4 text-xl font-extrabold text-slate-900">لا تملك صلاحية الوصول</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          {message || 'هذه الصفحة غير متاحة لحسابك. إذا كنت تحتاجها في عملك، اطلب من مدير النظام منحك الصلاحية من «الإعدادات ← إدارة المستخدمين».'}
        </p>
        <Link to="/dashboard" className="mt-6 inline-block rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800">
          العودة للوحة التحكم
        </Link>
      </div>
    </div>
  )
}
