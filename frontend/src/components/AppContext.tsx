"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

import { api, getStoredToken, getStoredUser } from "@/lib/api";
import type { DashboardSummaryOut, DemoUserItem, UserProfile } from "@/lib/types";

interface AppContextValue {
  user: UserProfile | null;
  summary: DashboardSummaryOut | null;
  demoUsers: DemoUserItem[];
  setUser: (user: UserProfile | null) => void;
  refreshSummary: () => Promise<DashboardSummaryOut | null>;
}

const AppContext = createContext<AppContextValue>({
  user: null,
  summary: null,
  demoUsers: [],
  setUser: () => {},
  refreshSummary: async () => null,
});

export function useApp() {
  return useContext(AppContext);
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLoginPage = pathname === "/login";

  const [user, setUser] = useState<UserProfile | null>(null);
  const [summary, setSummary] = useState<DashboardSummaryOut | null>(null);
  const [demoUsers, setDemoUsers] = useState<DemoUserItem[]>([]);

  const demoUsersLoadedRef = useRef(false);
  const summaryLoadedForUserRef = useRef<string | null>(null);

  const refreshSummary = useCallback(async () => {
    if (!getStoredToken()) return null;
    try {
      const data = await api.dashboardSummary();
      setSummary(data);
      return data;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (isLoginPage) {
      summaryLoadedForUserRef.current = null;
      return;
    }

    const stored = getStoredUser();
    setUser(stored);

    const token = getStoredToken();
    if (!token || !stored) return;

    // Fetch demoUsers once per session (avoid re-fetching on every route change)
    if (!demoUsersLoadedRef.current) {
      demoUsersLoadedRef.current = true;
      api
        .demoUsers()
        .then(setDemoUsers)
        .catch(() => {
          demoUsersLoadedRef.current = false;
        });
    }

    // Fetch dashboard summary once per authenticated user session (pages can call refreshSummary after mutations)
    if (summaryLoadedForUserRef.current !== stored.id) {
      summaryLoadedForUserRef.current = stored.id;
      refreshSummary();
    }
  }, [isLoginPage, pathname, refreshSummary]);

  return (
    <AppContext.Provider value={{ user, summary, demoUsers, setUser, refreshSummary }}>
      {children}
    </AppContext.Provider>
  );
}
