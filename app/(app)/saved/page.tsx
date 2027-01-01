"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useSession } from "../../lib/forooms-api";
import { useSavedPages } from "../../lib/saved";
import { PostGrid } from "../_ui/grid";
import { AuthButton } from "../_ui/auth-button";
import { Empty, ErrorBox, LoadMore, PageHead } from "../_ui/discover-bits";

/**
 * Saved (the app's saved.tsx): posts you bookmarked, newest saved first,
 * a page at a time. Only you can see this.
 */
export default function SavedPage() {
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const saved = useSavedPages(signedIn);
  const posts = useMemo(() => {
    const seen = new Set<string>();
    return (saved.data?.pages.flatMap((p) => p.posts) ?? []).filter((p) => !seen.has(p.id) && seen.add(p.id));
  }, [saved.data]);

  return (
    <div className="dx-page">
      <PageHead title="saved" />
      <p className="dx-lede" style={{ marginBottom: 18 }}>Only you can see this.</p>
      {session.status === "loading" || (signedIn && saved.isPending) ? <div className="fx-spinner" /> : null}
      {session.status === "signedOut" ? (
        <Empty title="Sign in to see what you saved">
          <AuthButton className="dx-pill dx-pill--orange">sign in</AuthButton>
        </Empty>
      ) : null}
      {saved.isError ? <ErrorBox error={saved.error} onRetry={() => void saved.refetch()} /> : null}
      {saved.isSuccess && !posts.length && !saved.hasNextPage ? (
        <Empty title="Nothing saved yet">
          Tap the bookmark on any post to keep it here. <Link href="/explore">Explore</Link>
        </Empty>
      ) : null}
      <PostGrid posts={posts} />
      <LoadMore query={saved} />
    </div>
  );
}
