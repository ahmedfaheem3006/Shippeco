import { useAuthStore } from '../hooks/useAuthStore';
import { env } from './env';

const API_BASE_URL = env.apiUrl;

/** Thrown for any non-2xx response. Still an Error with the server's message
 *  (so existing `err.message` callers are unchanged), plus the HTTP status
 *  and per-field validation details when the Backend sends them. */
export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details: { field: string; message: string }[];
  /** The server's `error.details` as sent (an object such as { problems } / { issues } is kept here). */
  readonly rawDetails?: unknown;
  /** The whole JSON body (e.g. a DHL refusal answers 422 with { success: false, data }). */
  readonly body?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown, body?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = Array.isArray(details) ? (details as { field: string; message: string }[]) : [];
    this.rawDetails = details;
    this.body = body;
  }
}

class ApiClient {
  private getHeaders() {
    const token = useAuthStore.getState().token;
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }

  async get<T = any>(endpoint: string, init?: { signal?: AbortSignal }): Promise<T> {
    const res = await fetch(`${API_BASE_URL}${endpoint}`, { headers: this.getHeaders(), signal: init?.signal });
    return this.handleResponse(res);
  }

  async post<T = any>(endpoint: string, body: any): Promise<T> {
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(body),
    });
    return this.handleResponse(res);
  }

  async postFormData<T = any>(endpoint: string, formData: FormData): Promise<T> {
    const token = useAuthStore.getState().token;
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    return this.handleResponse(res);
  }

  async put<T = any>(endpoint: string, body: any): Promise<T> {
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify(body),
    });
    return this.handleResponse(res);
  }

  async patch<T = any>(endpoint: string, body: any): Promise<T> {
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify(body),
    });
    return this.handleResponse(res);
  }

  async delete<T = any>(endpoint: string, body?: unknown): Promise<T> {
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return this.handleResponse(res);
  }

  private async handleResponse(res: Response) {
    const json = await res.json().catch(() => null);
    
    if (res.status === 401) {
      if (!res.url.includes('/auth/login')) {
        useAuthStore.getState().logout({ keepLocation: true });
        throw new Error('جلسة العمل منتهية. الرجاء تسجيل الدخول مجدداً.');
      }
      return json;
    }

    if (!res.ok) {
      throw new ApiError(
        json?.error?.message || json?.message || 'Internal server error',
        res.status,
        json?.error?.code,
        json?.error?.details,
        json,
      );
    }
    
    // ════════════════════════════════════════════════════════
    // KEY FIX: Return full response when meta/pagination exists
    // so that callers can access pagination info
    // ════════════════════════════════════════════════════════
    if (json?.success && json?.data !== undefined) {
      // If there's meta/pagination, return the whole object
      // so callers can do result.data + result.meta
      if (json.meta || json.pagination) {
        return json;
      }
      // Simple response — unwrap data
      return json.data;
    }
    
    return json;
  }
}

export const api = new ApiClient();