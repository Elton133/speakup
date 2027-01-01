import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";

/**
 * Usernames built from the name as it's typed, and whether the current one
 * is free. Asked a moment after typing stops, not on every keystroke.
 */
export function useHandleSuggestions(name: string, handle: string) {
  const [state, setState] = useState<{ suggestions: string[]; available?: boolean; checking: boolean }>({ suggestions: [], checking: false });
  useEffect(() => {
    const n = name.trim();
    const h = handle.trim();
    if (!n && h.length < 3) return;
    let live = true;
    const timer = setTimeout(() => {
      setState((s) => ({ ...s, checking: true }));
      api<{ suggestions: string[]; available?: boolean }>("/auth/handles", { skipAuth: true, params: { name: n || undefined, handle: h.length >= 3 ? h : undefined } })
        .then((r) => live && setState((s) => ({ suggestions: r.suggestions.length ? r.suggestions : s.suggestions, available: r.available, checking: false })))
        .catch(() => live && setState((s) => ({ ...s, checking: false })));
    }, 350);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [name, handle]);
  return state;
}

