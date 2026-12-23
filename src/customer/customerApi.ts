import { env } from '../utils/env'
import { useCustomerAuthStore } from './customerAuthStore'

export class CustomerApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly details?: unknown
  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message)
    this.name = 'CustomerApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

/** Called when the server ends the session (expired / revoked / disabled). */
let onSessionEnded: ((code?: string) => void) | null = null
export function setCustomerSessionEndedHandler(fn: ((code?: string) => void) | null) {
  onSessionEnded = fn
}

export async function customerRequest<T = unknown>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown, opts: { auth?: boolean } = {}): Promise<T> {
  const token = useCustomerAuthStore.getState().token
  const useAuth = opts.auth !== false
  let res: Response
  try {
    res = await fetch(`${env.apiUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(useAuth && token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    })
  } catch {
    throw new CustomerApiError('NETWORK', 0, 'NETWORK')
  }
  const json = await res.json().catch(() => null)
  if (!res.ok || json?.success === false) {
    const code = json?.error?.code as string | undefined
    if (res.status === 401 && useAuth && token) {
      useCustomerAuthStore.getState().clear()
      onSessionEnded?.(code)
    }
    throw new CustomerApiError(json?.error?.message || 'ERROR', res.status, code, json?.error?.details)
  }
  return (json?.data ?? json) as T
}
