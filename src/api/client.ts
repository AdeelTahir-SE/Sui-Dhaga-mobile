import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { CONFIG } from '../constants/config';
import { ApiResponse } from '../types/api';

const TOKEN_KEY = 'sui_dhaga_auth_token';
const REFRESH_TOKEN_KEY = 'sui_dhaga_refresh_token';
const USER_KEY = 'sui_dhaga_user_data';

// Helper for cross-platform secure storage
export const storage = {
  async getToken(): Promise<string | null> {
    try {
      if (Platform.OS === 'web') {
        return typeof window !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
      }
      return await SecureStore.getItemAsync(TOKEN_KEY);
    } catch {
      return null;
    }
  },

  async setToken(token: string): Promise<void> {
    try {
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') localStorage.setItem(TOKEN_KEY, token);
      } else {
        await SecureStore.setItemAsync(TOKEN_KEY, token);
      }
    } catch (err) {
      console.warn('Failed to save token to storage', err);
    }
  },

  async removeToken(): Promise<void> {
    try {
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') localStorage.removeItem(TOKEN_KEY);
      } else {
        await SecureStore.deleteItemAsync(TOKEN_KEY);
      }
    } catch (err) {
      console.warn('Failed to remove token from storage', err);
    }
  },

  async getRefreshToken(): Promise<string | null> {
    try {
      if (Platform.OS === 'web') {
        return typeof window !== 'undefined' ? localStorage.getItem(REFRESH_TOKEN_KEY) : null;
      }
      return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
    } catch {
      return null;
    }
  },

  async setRefreshToken(refreshToken: string): Promise<void> {
    try {
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
      } else {
        await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
      }
    } catch (err) {
      console.warn('Failed to save refresh token to storage', err);
    }
  },

  async removeRefreshToken(): Promise<void> {
    try {
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') localStorage.removeItem(REFRESH_TOKEN_KEY);
      } else {
        await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
      }
    } catch (err) {
      console.warn('Failed to remove refresh token from storage', err);
    }
  },

  async getUser(): Promise<any | null> {
    try {
      if (Platform.OS === 'web') {
        const raw = typeof window !== 'undefined' ? localStorage.getItem(USER_KEY) : null;
        return raw ? JSON.parse(raw) : null;
      }
      const raw = await SecureStore.getItemAsync(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  async setUser(user: any): Promise<void> {
    try {
      const serialized = JSON.stringify(user);
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') localStorage.setItem(USER_KEY, serialized);
      } else {
        await SecureStore.setItemAsync(USER_KEY, serialized);
      }
    } catch (err) {
      console.warn('Failed to save user to storage', err);
    }
  },

  async getTailorProfile(userId?: string): Promise<any | null> {
    try {
      const key = `sui_dhaga_tailor_profile_${userId || 'default'}`;
      if (Platform.OS === 'web') {
        const raw = typeof window !== 'undefined' ? localStorage.getItem(key) : null;
        return raw ? JSON.parse(raw) : null;
      }
      const raw = await SecureStore.getItemAsync(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  async setTailorProfile(userId: string | undefined, profile: any): Promise<void> {
    try {
      const key = `sui_dhaga_tailor_profile_${userId || 'default'}`;
      const serialized = JSON.stringify(profile);
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') localStorage.setItem(key, serialized);
      } else {
        await SecureStore.setItemAsync(key, serialized);
      }
    } catch (err) {
      console.warn('Failed to save tailor profile to storage', err);
    }
  },

  async getTailorAvailability(tailorId?: string): Promise<any | null> {
    try {
      const cleanId = tailorId ? tailorId.replace(/^tailor_/, '') : 'default';
      const key = `sui_dhaga_tailor_avail_${cleanId}`;
      let raw: string | null = null;
      if (Platform.OS === 'web') {
        raw = typeof window !== 'undefined' ? localStorage.getItem(key) : null;
        if (!raw && tailorId && tailorId !== cleanId && typeof window !== 'undefined') {
          raw = localStorage.getItem(`sui_dhaga_tailor_avail_${tailorId}`);
        }
      } else {
        raw = await SecureStore.getItemAsync(key);
        if (!raw && tailorId && tailorId !== cleanId) {
          raw = await SecureStore.getItemAsync(`sui_dhaga_tailor_avail_${tailorId}`);
        }
      }
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  async setTailorAvailability(tailorId: string | undefined, timings: any): Promise<void> {
    try {
      if (!timings) return;
      const cleanId = tailorId ? tailorId.replace(/^tailor_/, '') : 'default';
      const key = `sui_dhaga_tailor_avail_${cleanId}`;

      // Compact the payload so it never exceeds 2048 bytes limit on mobile SecureStore
      let payloadToStore = timings;
      if (Array.isArray(timings)) {
        payloadToStore = timings.map((t: any) => ({
          day: t.day || t.dayOfWeek || t.day_of_week,
          dayOfWeek: t.dayOfWeek || t.day_of_week || t.day,
          isOpen: t.isOpen !== undefined ? Boolean(t.isOpen) : t.isAvailable !== undefined ? Boolean(t.isAvailable) : Boolean(t.is_available),
          isAvailable: t.isAvailable !== undefined ? Boolean(t.isAvailable) : t.isOpen !== undefined ? Boolean(t.isOpen) : Boolean(t.is_available),
          openTime: t.openTime || t.startTime || t.start_time || '09:00 AM',
          closeTime: t.closeTime || t.endTime || t.end_time || '08:00 PM',
          hasBreak: Boolean(t.hasBreak || t.has_break),
          breakStart: t.breakStart || t.break_start || null,
          breakEnd: t.breakEnd || t.break_end || null,
        }));
      }

      const serialized = JSON.stringify(payloadToStore);
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') {
          localStorage.setItem(key, serialized);
          if (tailorId && tailorId !== cleanId) {
            localStorage.setItem(`sui_dhaga_tailor_avail_${tailorId}`, serialized);
          }
        }
      } else {
        await SecureStore.setItemAsync(key, serialized);
        if (tailorId && tailorId !== cleanId) {
          await SecureStore.setItemAsync(`sui_dhaga_tailor_avail_${tailorId}`, serialized).catch(() => {});
        }
      }
    } catch (err) {
      console.warn('Failed to save tailor availability to storage', err);
    }
  },

  async removeUser(): Promise<void> {
    try {
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') localStorage.removeItem(USER_KEY);
      } else {
        await SecureStore.deleteItemAsync(USER_KEY);
      }
      apiCache.clear();
    } catch (err) {
      console.warn('Failed to remove user from storage', err);
    }
  },

  async getStoredMeasurements(): Promise<any[] | null> {
    try {
      if (Platform.OS === 'web') {
        const candidateKeys = [
          'sui_dhaga_saved_measurements',
          'sui_dhaga_measurement_profiles_v2',
          'sui_dhaga_measurement_profiles',
          'sui_dhaga_measurements',
        ];
        for (const k of candidateKeys) {
          const raw = typeof window !== 'undefined' ? localStorage.getItem(k) : null;
          if (raw) {
            try {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            } catch {}
          }
        }
        return null;
      }

      const raw = await SecureStore.getItemAsync('sui_dhaga_saved_measurements');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }

      const indexRaw = await SecureStore.getItemAsync('sui_dhaga_meas_index');
      if (indexRaw) {
        const ids = JSON.parse(indexRaw);
        if (Array.isArray(ids)) {
          const items: any[] = [];
          for (const id of ids) {
            const itemRaw = await SecureStore.getItemAsync(`sui_dhaga_meas_${id}`);
            if (itemRaw) {
              try { items.push(JSON.parse(itemRaw)); } catch {}
            }
          }
          if (items.length > 0) return items;
        }
      }
      return null;
    } catch {
      return null;
    }
  },

  async setStoredMeasurements(items: any[]): Promise<void> {
    try {
      const serialized = JSON.stringify(items);
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') {
          localStorage.setItem('sui_dhaga_saved_measurements', serialized);
          localStorage.setItem('sui_dhaga_measurement_profiles_v2', serialized);
        }
        return;
      }

      try {
        await SecureStore.setItemAsync('sui_dhaga_saved_measurements', serialized);
      } catch {
        // Fallback to per-item storage if full array exceeds limit
      }

      const ids = items.map((m) => m.id);
      await SecureStore.setItemAsync('sui_dhaga_meas_index', JSON.stringify(ids)).catch(() => {});
      for (const item of items) {
        await SecureStore.setItemAsync(`sui_dhaga_meas_${item.id}`, JSON.stringify(item)).catch(() => {});
      }
    } catch (err) {
      console.warn('Failed to save measurements to storage', err);
    }
  },
};

interface CacheRecord {
  etag: string;
  data: ApiResponse<any>;
  timestamp: number;
}

const httpCache = new Map<string, CacheRecord>();

export const apiCache = {
  get: (url: string) => httpCache.get(url),
  set: (url: string, etag: string, data: ApiResponse<any>) => {
    httpCache.set(url, { etag, data, timestamp: Date.now() });
  },
  invalidatePrefix: (prefix: string) => {
    for (const key of httpCache.keys()) {
      if (key.includes(prefix)) {
        httpCache.delete(key);
      }
    }
  },
  clear: () => httpCache.clear(),
};

export class ApiError extends Error {
  statusCode: number;
  data?: any;

  constructor(message: string, statusCode = 500, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.data = data;
  }
}

function formatErrorDetails(obj: any): string[] {
  if (!obj) return [];
  const messages: string[] = [];

  if (typeof obj === 'string') {
    return [obj.trim()];
  }

  // Zod flatten structure: { formErrors: string[], fieldErrors: Record<string, string[]> }
  if (obj.fieldErrors && typeof obj.fieldErrors === 'object') {
    Object.entries(obj.fieldErrors).forEach(([field, errs]) => {
      if (Array.isArray(errs) && errs.length > 0) {
        const validErrs = errs.filter((e) => typeof e === 'string' && e.trim());
        if (validErrs.length > 0) {
          messages.push(`${field}: ${validErrs.join(', ')}`);
        }
      } else if (typeof errs === 'string' && errs.trim()) {
        messages.push(`${field}: ${errs.trim()}`);
      }
    });
  }

  if (obj.formErrors && Array.isArray(obj.formErrors) && obj.formErrors.length > 0) {
    const validForms = obj.formErrors.filter((e: any) => typeof e === 'string' && e.trim());
    messages.push(...validForms);
  }

  // Zod issues array: { issues: [{ path: string[], message: string }] }
  if (Array.isArray(obj.issues)) {
    obj.issues.forEach((issue: any) => {
      if (issue?.message) {
        const path = Array.isArray(issue.path) && issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
        messages.push(`${path}${issue.message}`);
      }
    });
  }

  // General errors array
  if (Array.isArray(obj.errors)) {
    obj.errors.forEach((e: any) => {
      if (typeof e === 'string') {
        messages.push(e);
      } else if (e?.message) {
        const field = e.field || e.param || (Array.isArray(e.path) ? e.path.join('.') : e.path);
        messages.push(field ? `${field}: ${e.message}` : e.message);
      } else if (e?.msg) {
        const field = e.field || e.param || (Array.isArray(e.path) ? e.path.join('.') : e.path);
        messages.push(field ? `${field}: ${e.msg}` : e.msg);
      }
    });
  } else if (obj.errors && typeof obj.errors === 'object' && !obj.fieldErrors) {
    const sub = formatErrorDetails(obj.errors);
    if (sub.length > 0) {
      messages.push(...sub);
    } else {
      Object.entries(obj.errors).forEach(([field, val]) => {
        if (typeof val === 'string') messages.push(`${field}: ${val}`);
        else if (Array.isArray(val)) messages.push(`${field}: ${val.join(', ')}`);
        else if (val && typeof val === 'object' && (val as any).message) messages.push(`${field}: ${(val as any).message}`);
      });
    }
  }

  // General details array or object
  if (Array.isArray(obj.details)) {
    obj.details.forEach((d: any) => {
      if (typeof d === 'string') {
        messages.push(d);
      } else if (d?.message) {
        const path = Array.isArray(d.path) ? d.path.join('.') : d.path;
        messages.push(path ? `${path}: ${d.message}` : d.message);
      }
    });
  } else if (obj.details && typeof obj.details === 'object') {
    messages.push(...formatErrorDetails(obj.details));
  }

  return messages;
}

function extractErrorMessage(data: any, status: number): string {
  if (!data) return `Request failed with status ${status}`;

  if (typeof data === 'string') return data;

  // 1. Check for detailed Zod/fieldErrors/validation issues across all payload levels
  const detailedMessages = [
    ...(data.fieldErrors || data.formErrors ? formatErrorDetails(data) : []),
    ...(data.errors ? formatErrorDetails(data.errors) : []),
    ...(data.error && typeof data.error === 'object' ? formatErrorDetails(data.error) : []),
    ...(data.details ? formatErrorDetails(data.details) : []),
    ...(data.data && typeof data.data === 'object' ? formatErrorDetails(data.data) : []),
  ].filter(Boolean);

  if (detailedMessages.length > 0) {
    const unique = Array.from(new Set(detailedMessages));
    return unique.join('. ');
  }

  // 2. If data.message is an array
  if (Array.isArray(data.message)) {
    return data.message.join('. ');
  }

  // 3. If data.message is a string
  if (typeof data.message === 'string' && data.message.trim()) {
    return data.message.trim();
  }

  // 4. If data.error is a string
  if (typeof data.error === 'string' && data.error.trim()) {
    return data.error.trim();
  }

  return `Request failed with status ${status}`;
}

export interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
  skipAuth?: boolean;
  skipCache?: boolean;
  suppressAuthRedirect?: boolean;
  /** Timeout for multipart (FormData) uploads in ms. Defaults to 60000. */
  timeoutMs?: number;
}

export type AuthExpiredCallback = () => void;
let authExpiredListener: AuthExpiredCallback | null = null;

export type TokenRefreshedCallback = (newToken: string) => void;
let tokenRefreshedListener: TokenRefreshedCallback | null = null;

export function onTokenRefreshed(callback: TokenRefreshedCallback) {
  tokenRefreshedListener = callback;
}

export function isTokenExpired(token: string | null): boolean {
  if (!token) return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) {
      base64 += '=';
    }
    const g = globalThis as any;
    const decoded =
      typeof atob === 'function'
        ? atob(base64)
        : typeof g.Buffer !== 'undefined'
        ? g.Buffer.from(base64, 'base64').toString('utf8')
        : null;
    if (!decoded) return false;
    const payload = JSON.parse(decoded);
    if (!payload.exp) return false;
    // Expired or expiring within 60 seconds
    return Date.now() >= payload.exp * 1000 - 60000;
  } catch {
    return false;
  }
}

let refreshPromise: Promise<string | null> | null = null;

export async function tryRefreshToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const refreshToken = await storage.getRefreshToken();
      if (!refreshToken) return null;

      // 1. Primary: Backend refresh token endpoint
      try {
        const baseUrl = CONFIG.API_URL.replace(/\/+$/, '');
        const res = await fetch(`${baseUrl}/api/v1/auth/refresh-token`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ refreshToken }),
        });

        if (res.ok) {
          const json = await res.json();
          const session = json?.data?.session || json?.session || json?.data;
          const newToken = session?.access_token || session?.accessToken || session?.token;
          const newRefreshToken = session?.refresh_token || session?.refreshToken;

          if (newToken && typeof newToken === 'string') {
            await storage.setToken(newToken);
            if (newRefreshToken && typeof newRefreshToken === 'string') {
              await storage.setRefreshToken(newRefreshToken);
            }
            tokenRefreshedListener?.(newToken);
            return newToken;
          }
        }
      } catch (backendErr) {
        console.warn('[apiClient] Backend refresh token endpoint notice:', backendErr);
      }

      // 2. Resilient Fallback: Direct Supabase Auth token refresh endpoint
      try {
        const sbUrl = (CONFIG.SUPABASE_URL || 'https://nnuxpvskiypxsjsotvnz.supabase.co')
          .trim()
          .replace(/^["']|["']$/g, '')
          .replace(/\/+$/, '');
        const sbAnonKey = (CONFIG.SUPABASE_ANON_KEY || 'sb_publishable_k5aPuMNR-VUcCgA4SfZ16A_KFOTkpt6')
          .trim()
          .replace(/^["']|["']$/g, '');

        if (sbUrl && sbAnonKey) {
          const res = await fetch(`${sbUrl}/auth/v1/token?grant_type=refresh_token`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              apikey: sbAnonKey,
            },
            body: JSON.stringify({ refresh_token: refreshToken }),
          });

          if (res.ok) {
            const data = await res.json();
            const newToken = data?.access_token;
            const newRefreshToken = data?.refresh_token;

            if (newToken && typeof newToken === 'string') {
              await storage.setToken(newToken);
              if (newRefreshToken && typeof newRefreshToken === 'string') {
                await storage.setRefreshToken(newRefreshToken);
              }
              tokenRefreshedListener?.(newToken);
              return newToken;
            }
          }
        }
      } catch (sbErr) {
        console.warn('[apiClient] Supabase direct refresh error:', sbErr);
      }

      return null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export function onAuthExpired(callback: AuthExpiredCallback) {
  authExpiredListener = callback;
}

function handleAuthExpirationIfNeeded(status: number, message?: string) {
  if (status === 401) {
    authExpiredListener?.();
  }
}

export async function apiClient<T = any>(endpoint: string, options: RequestOptions = {}): Promise<ApiResponse<T>> {
  const { params, skipAuth = false, skipCache = false, headers: customHeaders, timeoutMs, ...fetchOptions } = options;
  const isGet = !fetchOptions.method || fetchOptions.method.toUpperCase() === 'GET';

  let baseUrl = CONFIG.API_URL.replace(/\/+$/, '');
  let path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;

  if (!path.startsWith('/api/v1')) {
    path = `/api/v1${path}`;
  }

  let url = `${baseUrl}${path}`;

  if (params) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        searchParams.append(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += (url.includes('?') ? '&' : '?') + queryString;
    }
  }

  const isFormData =
    (typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData) ||
    Boolean(fetchOptions.body && typeof (fetchOptions.body as any).append === 'function');

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(customHeaders as Record<string, string>),
  };

  if (!isFormData && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  } else if (isFormData) {
    delete headers['Content-Type'];
  }

  if (!skipAuth) {
    const token = await storage.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  // If GET and not skipping cache, attach ETag if available
  const cachedEntry = isGet && !skipCache ? apiCache.get(url) : null;
  if (cachedEntry?.etag) {
    headers['If-None-Match'] = cachedEntry.etag;
  }

  // If body is FormData, use XMLHttpRequest to prevent expo/fetch "Unsupported FormDataPart implementation" error
  if (isFormData) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(fetchOptions.method || 'POST', url, true);

      Object.entries(headers).forEach(([key, value]) => {
        if (value) {
          xhr.setRequestHeader(key, value);
        }
      });

      xhr.onload = () => {
        let data: any = {};
        try {
          data = xhr.responseText ? JSON.parse(xhr.responseText) : {};
        } catch {
          data = { raw: xhr.responseText };
        }

        if (xhr.status >= 200 && xhr.status < 300) {
          resolve({
            success: data.success !== undefined ? data.success : true,
            message: data.message,
            data: data.data !== undefined ? data.data : data,
            error: data.error,
          });
        } else {
          const errorMessage = extractErrorMessage(data, xhr.status);
          reject(new ApiError(errorMessage, xhr.status, data));
        }
      };

      xhr.onerror = () => {
        reject(new ApiError('Network request failed. Please check your internet connection.', 0));
      };

      xhr.ontimeout = () => {
        reject(new ApiError('Request timed out. Please try again.', 0));
      };

      xhr.onabort = () => {
        reject(new ApiError('Request cancelled.', 0));
      };

      const { signal } = fetchOptions;
      if (signal?.aborted) {
        reject(new ApiError('Request cancelled.', 0));
        return;
      }
      signal?.addEventListener('abort', () => xhr.abort());

      xhr.timeout = timeoutMs ?? 60000;
      xhr.send(fetchOptions.body as any);
    });
  }

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      headers,
    });

    // 304 Not Modified: Backend confirmed cached data is 100% current and unchanged
    if (isGet && response.status === 304 && cachedEntry) {
      return cachedEntry.data as ApiResponse<T>;
    }

    const responseText = await response.text();
    let data: any = {};
    try {
      data = responseText ? JSON.parse(responseText) : {};
    } catch {
      data = { raw: responseText };
    }

    if (!response.ok) {
      // If 401 Unauthorized, automatically attempt to refresh token and retry request seamlessly
      if (
        response.status === 401 &&
        !skipAuth &&
        !endpoint.includes('refresh-token') &&
        !endpoint.includes('login') &&
        !endpoint.includes('register')
      ) {
        const newToken = await tryRefreshToken();
        if (newToken) {
          const retryHeaders = {
            ...headers,
            Authorization: `Bearer ${newToken}`,
          };
          const retryRes = await fetch(url, {
            ...fetchOptions,
            headers: retryHeaders,
          });
          const retryText = await retryRes.text();
          let retryData: any = {};
          try {
            retryData = retryText ? JSON.parse(retryText) : {};
          } catch {
            retryData = { raw: retryText };
          }
          if (retryRes.ok) {
            const retryResult: ApiResponse<T> = {
              success: retryData.success !== undefined ? retryData.success : true,
              message: retryData.message,
              data: retryData.data !== undefined ? retryData.data : retryData,
              error: retryData.error,
            };
            if (isGet && !skipCache) {
              const etag = retryRes.headers?.get ? retryRes.headers.get('etag') : null;
              if (etag) {
                apiCache.set(url, etag, retryResult);
              }
            }
            return retryResult;
          }
        }
      }

      const errorMessage = extractErrorMessage(data, response.status);
      if (!options.suppressAuthRedirect) {
        handleAuthExpirationIfNeeded(response.status, errorMessage);
      }
      throw new ApiError(errorMessage, response.status, data);
    }

    const result: ApiResponse<T> = {
      success: data.success !== undefined ? data.success : true,
      message: data.message,
      data: data.data !== undefined ? data.data : data,
      error: data.error,
    };

    if (isGet && !skipCache) {
      const etag = response.headers?.get ? response.headers.get('etag') : null;
      if (etag) {
        apiCache.set(url, etag, result);
      }
    } else if (!isGet) {
      // Automatically invalidate related cached resources upon mutations (POST/PUT/PATCH/DELETE)
      const resourceSegment = path.split('/')[3] || path.split('/')[2];
      if (resourceSegment) {
        apiCache.invalidatePrefix(resourceSegment);
      }
    }

    return result;
  } catch (error: any) {
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(error?.message || 'Network request failed. Please check your internet connection.', 0);
  }
}
