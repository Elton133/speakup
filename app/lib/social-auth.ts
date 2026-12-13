"use client";

/**
 * Google and Apple sign-in on the web. Both hand us an OpenID Connect ID
 * token in the browser; the API verifies it and starts a normal Forooms
 * session (see server/src/modules/auth/oauth.ts). Nothing here is a secret:
 * client ids are public by design.
 */

export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
export const APPLE_SERVICES_ID = process.env.NEXT_PUBLIC_APPLE_SERVICES_ID ?? "";

const loading = new Map<string, Promise<void>>();
function loadScript(src: string) {
  let p = loading.get(src);
  if (!p) {
    p = new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        loading.delete(src);
        reject(new Error(`Couldn't load ${src}`));
      };
      document.head.appendChild(s);
    });
    loading.set(src, p);
  }
  return p;
}

/* -------------------------------------------------------------- Google ---- */

type GoogleId = {
  initialize(o: { client_id: string; callback: (r: { credential?: string }) => void; ux_mode?: "popup"; auto_select?: boolean; itp_support?: boolean }): void;
  renderButton(el: HTMLElement, o: Record<string, unknown>): void;
};
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
    AppleID?: {
      auth: {
        init(o: { clientId: string; scope: string; redirectURI: string; usePopup: boolean; state?: string; nonce?: string }): void;
        signIn(): Promise<{ authorization: { id_token: string }; user?: { name?: { firstName?: string; lastName?: string } } }>;
      };
    };
  }
}

/**
 * Renders Google's own button into `el` (their branding rules require it for
 * the ID-token flow) and calls `onToken` with the ID token after sign-in.
 */
export async function mountGoogleButton(el: HTMLElement, opts: { text: "signin_with" | "signup_with" | "continue_with"; theme?: "outline" | "filled_black"; onToken: (idToken: string) => void }) {
  await loadScript("https://accounts.google.com/gsi/client");
  const id = window.google?.accounts.id;
  if (!id) throw new Error("Google sign-in didn't load.");
  id.initialize({ client_id: GOOGLE_CLIENT_ID, ux_mode: "popup", itp_support: true, callback: (r) => r.credential && opts.onToken(r.credential) });
  el.replaceChildren();
  id.renderButton(el, { type: "standard", theme: opts.theme ?? "outline", size: "large", shape: "pill", text: opts.text, logo_alignment: "center", width: Math.min(400, Math.round(el.clientWidth) || 360) });
}

/* --------------------------------------------------------------- Apple ---- */

/**
 * Opens Apple's sign-in popup. Resolves with the ID token, plus the person's
 * name — Apple sends the name only on the very first sign-in, and only here.
 * Resolves null if the person closed the popup.
 */
export async function signInWithApple(): Promise<{ idToken: string; name: string | null } | null> {
  await loadScript("https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js");
  const apple = window.AppleID;
  if (!apple) throw new Error("Apple sign-in didn't load.");
  // Must exactly match a Return URL registered on the Services ID.
  apple.auth.init({ clientId: APPLE_SERVICES_ID, scope: "name email", redirectURI: `${location.origin}/signin`, usePopup: true });
  try {
    const r = await apple.auth.signIn();
    const n = r.user?.name;
    const name = [n?.firstName, n?.lastName].filter(Boolean).join(" ").trim() || null;
    return { idToken: r.authorization.id_token, name };
  } catch (err) {
    const code = (err as { error?: string })?.error;
    if (code === "popup_closed_by_user" || code === "user_cancelled_authorize") return null;
    throw err;
  }
}
