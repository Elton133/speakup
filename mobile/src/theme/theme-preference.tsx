import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import { useColorScheme } from "react-native";
import { darkTheme, lightTheme, type Theme, type ThemeColors } from "./tokens";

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
  return useContext(Context);
}

/** The stored preference wins; "system" defers to the OS setting. */
export function useTheme(): Theme {
  const { mode } = useContext(Context);
  const system = useColorScheme();
  const resolved = mode === "system" ? (system === "dark" ? "dark" : "light") : mode;
  return resolved === "dark" ? darkTheme : lightTheme;
}

export function useColors(): ThemeColors {
  return useTheme().colors;
}
