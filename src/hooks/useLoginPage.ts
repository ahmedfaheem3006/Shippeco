import { useCallback, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuthStore } from './useAuthStore'
import { api } from '../utils/apiClient'
import { safeStaffRedirect } from '../utils/permissions'

export function useLoginPage() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const setUser = useAuthStore((s) => s.setUser)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  const [isRegister, setIsRegister] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')

  const canLogin = useMemo(() => {
    if (isRegister) return Boolean(username.trim() && password && confirmPassword && name.trim())
    return Boolean(username.trim() && password)
  }, [isRegister, name, password, confirmPassword, username])

  const login = useCallback(async () => {
    setError(null)
    const u = username.trim()
    if (!u || !password) {
      setError('أدخل البريد الإلكتروني وكلمة المرور')
      return
    }

    setLoading(true)
    try {
      const response = await api.post('/auth/login', {
        email: u,
        password: password
      })

      // إذا فشل تسجيل الدخول (مثلاً 401) الـ apiClient بيرجع الـ JSON اللي فيه الخطأ
      if (response && response.error) {
        throw new Error(response.error.message || response.message || 'فشل تسجيل الدخول')
      }

      if (!response || !response.user) {
        throw new Error('بيانات غير صحيحة من السيرفر')
      }

      const { user, token } = response

      // Validate eligibility BEFORE persisting any session/token state —
      // the backend already rejects non-approved logins before issuing a
      // token, but we don't trust that alone: never let a partially-valid
      // response leave the app looking logged in.
      if (user.status !== 'approved') {
        setError('حسابك قيد المراجعة أو معطل، يرجى التواصل مع الإدارة')
        return
      }

      setUser({
        id: user.id,
        username: user.email,
        name: user.full_name || user.name,
        role: user.role,
        status: user.status,
        permissions: Array.isArray(user.permissions) ? user.permissions : undefined,
      }, token)

      nav(safeStaffRedirect(params.get('next')), { replace: true })
    } catch (e: any) {
      setError(e.message || 'فشل تسجيل الدخول')
    } finally {
      setLoading(false)
    }
  }, [nav, params, password, setUser, username])

  // Staff self-registration is closed on the server (403) — accounts are created
  // by an administrator. Kept as a no-op so the page's form logic stays simple.
  const register = useCallback(async () => {
    setError('حسابات الموظفين يُنشئها مدير النظام من إدارة المستخدمين.')
  }, [])

  return {
    loading,
    error,
    username,
    setUsername,
    password,
    setPassword,
    confirmPassword,
    setConfirmPassword,
    name,
    setName,
    phone,
    setPhone,
    isRegister,
    setIsRegister,
    canLogin,
    login,
    register,
  }
}
