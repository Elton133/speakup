"use client";

import { useSyncExternalStore } from "react";

/** The iPhone app on the App Store (ascAppId in mobile/eas.json). */
export const APP_STORE_URL = "https://apps.apple.com/app/id6853677229";

const noop = () => () => undefined;

/** "ios", "android" or "other", read once on the client (the server says "other"). */
export function usePlatform(): "ios" | "android" | "other" {
  return useSyncExternalStore(
    noop,
    () => {
      const ua = navigator.userAgent;
      // iPadOS reports itself as a Mac; a touch screen gives it away.
      if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
      if (/Android/.test(ua)) return "android";
      return "other";
    },
    () => "other",
  );
}

/**
 * Under an invite: on an iPhone, open it in the app (or get the app); on
 * Android, where there's no app yet, say the website is the way in.
 */
export function AppNote({ deepLink }: { deepLink: string }) {
  const platform = usePlatform();
  if (platform === "ios") {
    return (
      <div className="cr-actions">
        <a className="ck-pillbtn ck-pillbtn--dark" href={deepLink}>open in the app</a>
        <a className="ck-pillbtn ck-pillbtn--dark" href={APP_STORE_URL} target="_blank" rel="noopener">get it on the App Store</a>
      </div>
    );
  }
  if (platform === "android") {
    return <p className="cr-hint">The Android app isn&apos;t out yet. Use Forooms right here on the web: it all works in your browser.</p>;
  }
  return (
    <p className="cr-hint">
      On an iPhone? <a href={APP_STORE_URL} target="_blank" rel="noopener" style={{ color: "#fff", fontWeight: 700 }}>Get the app on the App Store</a>. On Android, use Forooms here on the web.
    </p>
  );
}
