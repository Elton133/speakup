import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  use,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

export type ThemeMode = "light" | "dark" | "system";
export const THEME_MODES: ThemeMode[] = ["light", "dark", "system"];

const STORAGE_KEY = "speakup.theme-mode";

function isMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}

type ThemeModeContext = {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  /** False until the stored preference has been read back. */
  ready: boolean;
};

const Context = createContext<ThemeModeContext>({
  mode: "system",
  setMode: () => {},
  ready: false,
});

export function ThemePreferenceProvider({ children }: PropsWithChildren) {
  const [mode, setModeState] = useState<ThemeMode>("system");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (!cancelled && isMode(stored)) setModeState(stored);
      })
      // A missing or unreadable preference is not worth surfacing; system is a fine default.
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  }, []);

  const value = useMemo(() => ({ mode, setMode, ready }), [mode, setMode, ready]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useThemeMode() {
  return use(Context);
}

export type Scheme = "light" | "dark";

/**
 * The resolved scheme. The stored preference wins; "system" defers to the OS.
 *
 * This deliberately returns only the scheme, not a palette. Colours come from
 * `useSocial()` in `theme/social.ts`, which is the app's single source of
 * colour — the palette that used to live here is gone.
 */
export function useTheme(): { scheme: Scheme } {
  // SpeakUp is dark-only. The stored preference and the OS setting are both
  // ignored; the light palette stays in the codebase but is never selected.
  return { scheme: "dark" };
}
