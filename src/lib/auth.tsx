import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ApiError, jsonRequest, rawRequest, request } from './api';

export type Role = 'TEACHER' | 'STUDENT' | 'SUPER_ADMIN';
export type Account = { id: string; name: string; email: string; role: Role };
type Session = { accessToken: string; expiresIn: number; user: Account };

export function accountHome(role: Role): string {
  return { TEACHER: '/teacher', STUDENT: '/student', SUPER_ADMIN: '/admin' }[role];
}
type Auth = {
  ready: boolean;
  account: Account | null;
  teacher: Account | null;
  login(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
  call<T>(path: string, options?: RequestInit): Promise<T>;
  download(path: string): Promise<Blob>;
};

const key = 'quizhub.teacher-session';
const AuthContext = createContext<Auth | null>(null);
let pendingRefresh: Promise<Session> | null = null;

function rotate(): Promise<Session> {
  pendingRefresh ??= request<Session>('/auth/refresh', { method: 'POST' }).finally(() => {
    pendingRefresh = null;
  });
  return pendingRefresh;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const session = useRef<Session | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [ready, setReady] = useState(false);

  const apply = useCallback((value: Session | null) => {
    session.current = value;
    setAccount(value?.user ?? null);
    if (value) localStorage.setItem(key, '1');
    else localStorage.removeItem(key);
  }, []);

  useEffect(() => {
    if (!localStorage.getItem(key)) {
      setReady(true);
      return;
    }
    let cancelled = false;
    void rotate().then(value => {
      if (!cancelled) apply(value);
    }).catch((error: unknown) => {
      if (!cancelled && error instanceof ApiError && error.status === 401) apply(null);
    }).finally(() => {
      if (!cancelled) setReady(true);
    });
    return () => { cancelled = true; };
  }, [apply]);

  const withSession = useCallback(async <T,>(action: (token: string) => Promise<T>): Promise<T> => {
    const used = session.current;
    if (!used) throw new ApiError(401);
    try {
      return await action(used.accessToken);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401 || !session.current) throw error;
      if (session.current !== used) return action(session.current.accessToken);
      let next: Session;
      try {
        next = await rotate();
      } catch (refreshError) {
        if (refreshError instanceof ApiError && refreshError.status === 401) apply(null);
        throw refreshError;
      }
      if (!session.current) throw new ApiError(401);
      apply(next);
      return action(next.accessToken);
    }
  }, [apply]);

  const call = useCallback(<T,>(path: string, options?: RequestInit) =>
    withSession(token => request<T>(path, options, token)), [withSession]);
  const download = useCallback((path: string) =>
    withSession(async token => (await rawRequest(path, {}, token)).blob()), [withSession]);

  const login = useCallback(async (email: string, password: string) => {
    apply(await request<Session>('/auth/login', jsonRequest('POST', { email, password })));
  }, [apply]);

  const logout = useCallback(async () => {
    if (pendingRefresh) await pendingRefresh.catch(() => undefined);
    await request<void>('/auth/logout', { method: 'POST' });
    apply(null);
  }, [apply]);

  return <AuthContext.Provider value={{ account, teacher: account?.role === 'TEACHER' ? account : null, ready, login, logout, call, download }}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('AuthProvider is required');
  return auth;
}
