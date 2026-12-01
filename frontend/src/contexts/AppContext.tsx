import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import i18n from "@/i18n";
import { api, tokenStore } from "@/services/api";
import type { Locale, Theme, TokenPair, User } from "@/services/types";

interface Preferences {
  theme: Theme;
  locale: Locale;
}

interface PreferencesContextValue extends Preferences {
  setTheme: (theme: Theme) => void;
  setLocale: (locale: Locale) => void;
  toggleTheme: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

const THEME_KEY = "soc.theme";
const LOCALE_KEY = "soc.locale";

function initialTheme(): Theme {
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === "light" || stored === "dark") return stored;
  return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function initialLocale(): Locale {
  return localStorage.getItem(LOCALE_KEY) === "fa" ? "fa" : "en";
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(initialTheme);
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const queryClient = useQueryClient();

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = locale;
    root.dir = locale === "fa" ? "rtl" : "ltr";
    localStorage.setItem(LOCALE_KEY, locale);
  }, [locale]);

  const setTheme = useCallback((next: Theme) => setThemeState(next), []);

  const setLocale = useCallback(
    (next: Locale) => {
      setLocaleState(next);
      void i18n.changeLanguage(next);
      queryClient.invalidateQueries();
    },
    [queryClient],
  );

  const toggleTheme = useCallback(
    () => setThemeState((current) => (current === "dark" ? "light" : "dark")),
    [],
  );

  const value = useMemo(
    () => ({ theme, locale, setTheme, setLocale, toggleTheme }),
    [theme, locale, setTheme, setLocale, toggleTheme],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error("usePreferences must be used inside PreferencesProvider");
  return context;
}

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------
interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  has: (...permissions: string[]) => boolean;
  hasAny: (permissions: string[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const { setLocale, setTheme } = usePreferences();

  const applyUserPreferences = useCallback(
    (next: User) => {
      if (next.locale) setLocale(next.locale);
      if (next.theme) setTheme(next.theme);
    },
    [setLocale, setTheme],
  );

  const refresh = useCallback(async () => {
    if (!tokenStore.access) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await api.get<User>("/auth/me");
      setUser(me);
    } catch {
      tokenStore.clear();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(
    async (email: string, password: string) => {
      const tokens = await api.post<TokenPair>("/auth/login", { email, password });
      tokenStore.set(tokens);
      const me = await api.get<User>("/auth/me");
      setUser(me);
      applyUserPreferences(me);
      return me;
    },
    [applyUserPreferences],
  );

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout", { refresh_token: tokenStore.refresh });
    } catch {
      /* local sign-out must always succeed */
    }
    tokenStore.clear();
    setUser(null);
  }, []);

  const has = useCallback(
    (...permissions: string[]) => {
      if (!user) return false;
      if (user.is_superuser) return true;
      return permissions.every((permission) => user.permissions.includes(permission));
    },
    [user],
  );

  const hasAny = useCallback(
    (permissions: string[]) => {
      if (!user) return false;
      if (user.is_superuser) return true;
      return permissions.some((permission) => user.permissions.includes(permission));
    },
    [user],
  );

  const value = useMemo(
    () => ({ user, loading, login, logout, refresh, has, hasAny }),
    [user, loading, login, logout, refresh, has, hasAny],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
