import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  applyTheme,
  loadSavedTheme,
  getSystemTheme,
  onSystemThemeChange,
  saveTheme,
  type Theme,
} from "./theme";

type ThemeContextValue = {
  theme: Theme;
  /** True when the learner chose the theme; false when it follows the OS. */
  explicit: boolean;
  setTheme: (theme: Theme) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<Theme | null>(loadSavedTheme);
  const [system, setSystem] = useState<Theme>(getSystemTheme);
  const theme = saved ?? system;

  useEffect(() => onSystemThemeChange(setSystem), []);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    // If storage fails the choice still applies for this visit.
    saveTheme(next);
    setSaved(next);
  }, []);

  const value = useMemo(
    () => ({ theme, explicit: saved !== null, setTheme }),
    [theme, saved, setTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider");
  return context;
}
