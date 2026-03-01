import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import api from "../api";

const AuthContext = createContext(null);
const AUTH_SYNC_KEY = 'roomDesigner.auth.sync.v1';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authHydrated, setAuthHydrated] = useState(false);
  const loggedHydrationStatus = useRef(false);

  const applyUser = (nextUser) => {
    setUser(nextUser || null);
  };

  const loadMe = useCallback(async () => {
    try {
      const res = await api.get("/auth/me");
      if (process.env.NODE_ENV !== "production" && !loggedHydrationStatus.current) {
        console.info(`[room-designer auth] /api/auth/me status=${res?.status}`);
        loggedHydrationStatus.current = true;
      }
      applyUser(res?.data?.success ? res.data.user : null);
    } catch (error) {
      if (process.env.NODE_ENV !== "production" && !loggedHydrationStatus.current) {
        const status = error?.response?.status || "ERR";
        console.info(`[room-designer auth] /api/auth/me status=${status}`);
        loggedHydrationStatus.current = true;
      }
      applyUser(null);
    } finally {
      setAuthHydrated(true);
    }
  }, []);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  const login = useCallback(async (email, password) => {
    await api.post("/auth/login", { email, password });
    await loadMe();
    try { localStorage.setItem(AUTH_SYNC_KEY, JSON.stringify({ type: 'login', at: Date.now() })); } catch {}
  }, [loadMe]);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {}
    applyUser(null);
    try { localStorage.setItem(AUTH_SYNC_KEY, JSON.stringify({ type: 'logout', at: Date.now() })); } catch {}
  }, []);

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key !== AUTH_SYNC_KEY || !event.newValue) return;
      try {
        const payload = JSON.parse(event.newValue);
        if (payload?.type === 'logout') {
          applyUser(null);
        } else if (payload?.type === 'login') {
          loadMe();
        }
      } catch {}
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [loadMe]);

  const value = useMemo(() => ({
    user,
    ready: authHydrated,
    authHydrated,
    login,
    logout,
    refresh: loadMe,
  }), [user, authHydrated, login, logout, loadMe]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
