"use client";

import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { PinIcon as HugePin, Settings01Icon, Settings02Icon } from "@hugeicons/core-free-icons";
import { cardFor } from "../../../lib/cards";
import "../../_ui/chat/chat.css";
import "../forums.css";

type P = { size?: number; className?: string; strokeWidth?: number };

function make(icon: IconSvgElement) {
  function Icon({ size = 20, className, strokeWidth = 1.8 }: P) {
    return <HugeiconsIcon icon={icon} size={size} color="currentColor" strokeWidth={strokeWidth} className={className} aria-hidden="true" />;
  }
  return Icon;
}

/** Icons only the foroom screens use (the shared set lives in _ui/icons.tsx). */
export const PinGlyph = make(HugePin);
export const RoomSettingsIcon = make(Settings02Icon);
export const SettingsIcon = make(Settings01Icon);

/** The foroom's mark: its photo, else an art card with its initial, like the app's ForumMark. */
export function ForumMark({ forum, size = 44 }: { forum: { id: string; name: string; avatarUrl?: string | null }; size?: number }) {
  const card = cardFor({ id: forum.name || forum.id });
  return (
    <span className="fr-mark" style={{ width: size, height: size, fontSize: Math.round(size * 0.42), backgroundImage: forum.avatarUrl ? undefined : `url(${card.image})` }} aria-hidden="true">
      {forum.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- user uploads on our own CDN
        <img src={forum.avatarUrl} alt="" />
      ) : (
        forum.name.trim().charAt(0).toLowerCase()
      )}
    </span>
  );
}

/** "Super moderator" for the owner, as the app says it. */
export function roleLabel(role: "owner" | "moderator" | "member" | null | undefined) {
  return role === "owner" ? "super moderator" : role === "moderator" ? "moderator" : null;
}

export function errorText(e: unknown, fallback = "That didn't work.") {
  return e instanceof Error && e.message ? e.message : fallback;
}
