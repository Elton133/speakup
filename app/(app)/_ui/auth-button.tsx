"use client";

import type { AuthMode } from "../../components/auth/auth-flow";
import { useAuthPrompt } from "./providers";

/** "Sign in" / "Sign up" anywhere in the app: opens the modal in place. */
export function AuthButton({ mode = "login", className = "fx-btn fx-btn--primary", children }: { mode?: AuthMode; className?: string; children: React.ReactNode }) {
  const prompt = useAuthPrompt();
  return (
    <button type="button" className={className} onClick={() => prompt(undefined, mode)}>
      {children}
    </button>
  );
}
