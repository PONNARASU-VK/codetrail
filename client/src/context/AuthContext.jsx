import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);   // false until we know whether someone is logged in
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    api('/auth/me').then((r) => setUser(r.user)).catch(() => setUser(null)).finally(() => setReady(true));
    const onExpired = () => { setUser(null); setExpired(true); };
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, []);

  const login = useCallback(async (identifier, password) => {
    const r = await api('/auth/login', { method: 'POST', body: { identifier, password } });
    setExpired(false); setUser(r.user); return r.user;
  }, []);
  const register = useCallback(async (form) => {
    const r = await api('/auth/register', { method: 'POST', body: form });
    setExpired(false); setUser(r.user); return r.user;
  }, []);
  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST', body: {} }).catch(() => {});
    setUser(null);
  }, []);
  const patchUser = useCallback((fields) => setUser((u) => (u ? { ...u, ...fields } : u)), []);

  const value = useMemo(() => ({ user, ready, expired, login, register, logout, patchUser }),
    [user, ready, expired, login, register, logout, patchUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
