/**
 * Небольшой клиент REST API Appwrite (вход и сохранения), без SDK.
 * Safari и другие браузеры блокируют сторонние cookie, поэтому, как и официальный Web SDK,
 * храним запасную копию сессии из заголовка X-Fallback-Cookies и отправляем её обратно.
 */
export interface AppwriteConfig { endpoint: string; projectId: string }

export class AppwriteError extends Error {
  /** status 0 = нет связи */
  constructor(message: string, readonly status: number, readonly type = '') { super(message); }
}

export type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export interface AppwriteClient {
  request<T>(method: Method, path: string, body?: unknown): Promise<T>;
  /** Заголовки текущей сессии для запросов, идущих мимо request (функция ИИ). */
  sessionHeaders(): Record<string, string>;
  clearSession(): void;
}

const COOKIE_KEY = 'startup-life:cookieFallback';

export function createAppwriteClient(cfg: AppwriteConfig): AppwriteClient {
  const base = cfg.endpoint.replace(/\/$/, '');
  let cookie = '';
  try { cookie = window.localStorage.getItem(COOKIE_KEY) ?? ''; } catch { /* хранилище недоступно */ }
  const setCookie = (value: string) => {
    cookie = value;
    try {
      if (value) window.localStorage.setItem(COOKIE_KEY, value);
      else window.localStorage.removeItem(COOKIE_KEY);
    } catch { /* сессия проживёт до перезагрузки */ }
  };
  const sessionHeaders = (): Record<string, string> => (cookie ? { 'X-Fallback-Cookies': cookie } : {});

  return {
    sessionHeaders,
    clearSession: () => setCookie(''),
    async request<T>(method: Method, path: string, body?: unknown): Promise<T> {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15_000);
      try {
        let res: Response, text: string;
        try {
          res = await fetch(base + path, {
            method,
            credentials: 'include',
            headers: {
              'X-Appwrite-Project': cfg.projectId,
              'X-Appwrite-Response-Format': '1.8.0',
              ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
              ...sessionHeaders(),
            },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
            signal: ctrl.signal,
          });
          text = await res.text();
        } catch {
          throw new AppwriteError('Нет связи с сервером', 0);
        }
        const fallback = res.headers.get('X-Fallback-Cookies');
        if (fallback) setCookie(fallback);
        let data: unknown = null;
        try { data = text ? JSON.parse(text) : null; } catch { /* не JSON */ }
        if (!res.ok) {
          const e = (data ?? {}) as { message?: string; type?: string };
          throw new AppwriteError(e.message ?? `Ошибка сервера: ${res.status}`, res.status, e.type);
        }
        return data as T;
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
