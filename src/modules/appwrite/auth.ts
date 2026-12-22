import { AppwriteError, type AppwriteClient } from './client';

export interface User { id: string; email: string; name: string }

interface Account { $id: string; email: string; name: string }

const MESSAGES: Record<string, string> = {
  user_invalid_credentials: 'Неверная почта или пароль',
  user_already_exists: 'Аккаунт с такой почтой уже есть. Войдите.',
  user_blocked: 'Аккаунт заблокирован',
  general_rate_limit_exceeded: 'Слишком много попыток. Подождите немного.',
  general_argument_invalid: 'Проверьте почту и пароль (не короче 8 символов)',
  password_recently_used: 'Выберите другой пароль',
  password_personal_data: 'Пароль не должен содержать имя или почту',
  general_unknown_origin: 'Этот адрес сайта не добавлен в платформы проекта Appwrite',
};

export const authMessage = (e: unknown): string =>
  e instanceof AppwriteError ? MESSAGES[e.type] ?? e.message : e instanceof Error ? e.message : String(e);

export function createAuth(client: AppwriteClient) {
  const current = async (): Promise<User> => {
    const a = await client.request<Account>('GET', '/account');
    return { id: a.$id, email: a.email, name: a.name };
  };
  const createSession = (email: string, password: string) =>
    client.request('POST', '/account/sessions/email', { email, password });

  const login = async (email: string, password: string): Promise<User> => {
    try {
      await createSession(email, password);
    } catch (e) {
      // Осталась старая сессия: закрываем и пробуем ещё раз
      if (!(e instanceof AppwriteError && e.type === 'user_session_already_exists')) throw e;
      await client.request('DELETE', '/account/sessions/current');
      await createSession(email, password);
    }
    return current();
  };

  return {
    current,
    login,
    async register(name: string, email: string, password: string): Promise<User> {
      await client.request('POST', '/account', { userId: 'unique()', email, password, ...(name ? { name } : {}) });
      return login(email, password);
    },
    async logout(): Promise<void> {
      try {
        await client.request('DELETE', '/account/sessions/current');
      } finally {
        client.clearSession();
      }
    },
  };
}
