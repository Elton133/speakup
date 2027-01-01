"use client";

import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { CheckmarkBadge01Icon } from "@hugeicons/core-free-icons";
import { ApiError } from "../../lib/forooms-api";
import { ChevronLeftIcon } from "./icons";
import "./discover.css";

/** Title row with a back button, as on the app's pin headers. */
export function PageHead({ title, right, back = true }: { title: string; right?: React.ReactNode; back?: boolean }) {
  const router = useRouter();
  return (
    <div className="dx-head">
      {back ? (
        <button
          type="button"
          className="dx-round"
          aria-label="Back"
          onClick={() => (window.history.length > 1 ? router.back() : router.push("/explore"))}
        >
          <ChevronLeftIcon size={22} />
        </button>
      ) : null}
      <h1 className="dx-title">{title}</h1>
      {right}
    </div>
  );
}

export function errorMessage(error: unknown) {
  if (error instanceof ApiError) return error.message;
  return "Check your connection and try again.";
}

export function ErrorBox({ error, onRetry, title = "That didn't load." }: { error: unknown; onRetry?: () => void; title?: string }) {
  return (
    <div className="dx-error" role="alert">
      <strong>{title}</strong>
      <p>{errorMessage(error)}</p>
      {onRetry ? (
        <button type="button" className="dx-pill dx-pill--ghost dx-pill--sm" onClick={onRetry}>
          try again
        </button>
      ) : null}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="dx-empty">
      <strong>{title}</strong>
      {children ? <span>{children}</span> : null}
    </div>
  );
}

/** "Load more" for infinite lists. Renders nothing when there is no next page. */
export function LoadMore({ query }: { query: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown } }) {
  if (!query.hasNextPage) return null;
  return (
    <div className="dx-more">
      <button type="button" className="dx-pill dx-pill--ghost" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
        {query.isFetchingNextPage ? "loading…" : "load more"}
      </button>
    </div>
  );
}

export function VerifiedTick({ size = 16, label = "Verified" }: { size?: number; label?: string }) {
  return (
    <span className="dx-tick" title={label} aria-label={label} role="img">
      <HugeiconsIcon icon={CheckmarkBadge01Icon} size={size} color="currentColor" strokeWidth={2} />
    </span>
  );
}

/** A channel's photo, else its colour with the first letter. */
export function ChannelAvatar({ channel, size = 40 }: { channel: { name: string; color: string; avatarUrl: string | null }; size?: number }) {
  return (
    <span className="dx-chav" style={{ width: size, height: size, background: channel.color, fontSize: size * 0.42 }}>
      {channel.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- user media from the API's CDN
        <img src={channel.avatarUrl} alt="" />
      ) : (
        channel.name.charAt(0).toUpperCase()
      )}
    </span>
  );
}
