import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, api } from "@/lib/api-client";
import type { ApiAuthor, ApiMedia, ApiPost, PostFormat } from "./types";

/**
 * Creators: people who make music, art, film, writing, design or photography
 * and want it seen. A creator profile sits on top of an ordinary account and
 * always comes with a broadcast channel (see `channels.ts`), created by the
 * server when the application is accepted.
 *
 * Server contract (not built yet — the dev bypass answers these):
 *
 *   GET  /creators/spotlight                 → { spotlight: Spotlight | null }   (this week's pick)
 *   GET  /creators?craft=&cursor=            → { creators, nextCursor }
 *   GET  /users/:handle/creator              → { creator }   (404 when they are not a creator)
 *   POST /creators/apply { crafts, tagline, links } → { creator }   (201; creates their channel)
 *
 * Addition the client also uses:
 *
 *   GET  /creators/showcase?craft=&cursor=   → { posts, nextCursor }
 *        Recent showcase posts (posts with a `format`) from creators.
 *
 * FAIR BOOST — what the server must do for discovery:
 *   New creators (accepted within the last 30 days, or under ~250 followers)
 *   must get a fair share of every discovery surface — at least one slot in
 *   three on GET /creators and /creators/showcase, and a regular turn in the
 *   weekly Spotlight rotation — independent of follower count. Ranking purely
 *   by followers locks newcomers out; reach should follow the work, not the
 *   audience someone already has. The server marks these with `isNew: true`.
 *   The client additionally interleaves new creators in the Creators rail (see
 *   `interleaveNewCreators`), so the promise holds even before the server
 *   ranks for it.
 */

/* --------------------------------------------------------------- types ---- */

export type Craft = "music" | "art" | "film" | "writing" | "design" | "photography";

export const CRAFTS: readonly Craft[] = ["music", "art", "film", "writing", "design", "photography"];

export const CRAFT_LABEL: Record<Craft, string> = {
  music: "Music",
  art: "Art",
  film: "Film",
  writing: "Writing",
  design: "Design",
  photography: "Photography",
};

export type CreatorLink = { label: string; url: string };

/**
 * One featured work: the media to preview, the post it opens, and its format.
 * A lyric has no media: it comes as a `photo` with an empty url and its first
 * line in `title`, and renders as a small serif card.
 */
export type FeaturedWork = ApiMedia & { postId?: string | null; format?: PostFormat | null };

export type CreatorProfile = {
  userId: string;
  /** The person behind it, for rendering without a second request. */
  user: ApiAuthor;
  crafts: Craft[];
  tagline: string;
  links: CreatorLink[];
  /** Featured works, newest first. A `postId` opens the full post. */
  featuredMedia: FeaturedWork[];
  /** Their automatic broadcast channel. */
  channelId: string;
  verified: boolean;
  spotlight?: boolean;
  /** New creators get a fair share of discovery (see FAIR BOOST above). */
  isNew?: boolean;
  followerCount?: number;
  /** Whether the viewer follows the creator's channel. */
  viewerFollowing?: boolean;
};

export type Spotlight = {
  creator: CreatorProfile;
  /** "Week of 1 December". */
  week: string;
  headline: string;
  blurb: string;
  /** The work to show large; falls back to the first featured item. */
  work: FeaturedWork | null;
};

export type ApplyInput = { crafts: Craft[]; tagline: string; links: CreatorLink[] };

type CreatorPage = { creators: CreatorProfile[]; nextCursor: string | null };
type ShowcasePage = { posts: ApiPost[]; nextCursor: string | null };

export const crk = {
  all: ["creators"] as const,
  spotlight: () => ["creators", "spotlight"] as const,
  list: (craft: Craft | null) => ["creators", "list", craft ?? "all"] as const,
  byHandle: (handle: string) => ["creators", "user", handle.toLowerCase()] as const,
  /** Starts with "posts" so a like patches these cards too (see api/keys.ts). */
  showcase: (craft: Craft | null) => ["posts", "showcase", craft ?? "all"] as const,
};

/* ------------------------------------------------------------- helpers ---- */

/**
 * Client half of the fair boost: never let more than two established creators
 * sit side by side while a new one is waiting. Order within each group is kept.
 */
export function interleaveNewCreators(list: CreatorProfile[]): CreatorProfile[] {
  const fresh = list.filter((c) => c.isNew);
  const known = list.filter((c) => !c.isNew);
  const out: CreatorProfile[] = [];
  while (fresh.length || known.length) {
    if (known.length) out.push(known.shift()!);
    if (fresh.length) out.push(fresh.shift()!);
    if (known.length && out.length % 3 !== 0) out.push(known.shift()!);
  }
  return out;
}

export function flattenCreators(data: { pages: CreatorPage[] } | undefined) {
  return data?.pages.flatMap((page) => page.creators) ?? [];
}

/* --------------------------------------------------------------- reads ---- */

export function useSpotlight() {
  return useQuery({
    queryKey: crk.spotlight(),
    queryFn: () => api<{ spotlight: Spotlight | null }>("/creators/spotlight"),
    select: (data) => data.spotlight,
    staleTime: 10 * 60_000,
  });
}

export function useCreators(craft: Craft | null = null) {
  return useInfiniteQuery({
    queryKey: crk.list(craft),
    queryFn: ({ pageParam }: { pageParam?: string }) =>
      api<CreatorPage>("/creators", { params: { craft: craft ?? undefined, cursor: pageParam } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: CreatorPage) => last.nextCursor ?? undefined,
  });
}

/** Null when the person is not a creator (the server answers 404). */
export function useCreatorByHandle(handle: string | undefined) {
  return useQuery({
    queryKey: crk.byHandle(handle ?? ""),
    queryFn: async () => {
      try {
        const data = await api<{ creator: CreatorProfile }>(
          `/users/${encodeURIComponent(handle ?? "")}/creator`,
        );
        return data.creator;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        if ((error as { response?: { status?: number } })?.response?.status === 404) return null;
        throw error;
      }
    },
    enabled: Boolean(handle),
  });
}

export function useShowcase(craft: Craft | null, enabled = true) {
  return useInfiniteQuery({
    queryKey: crk.showcase(craft),
    queryFn: ({ pageParam }: { pageParam?: string }) =>
      api<ShowcasePage>("/creators/showcase", {
        params: { craft: craft ?? undefined, cursor: pageParam },
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: ShowcasePage) => last.nextCursor ?? undefined,
    enabled,
  });
}

/* -------------------------------------------------------------- writes ---- */

export function useApplyAsCreator() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: ApplyInput) =>
      api<{ creator: CreatorProfile }>("/creators/apply", { method: "POST", data: input }),
    onSuccess: ({ creator }) => {
      client.setQueryData(crk.byHandle(creator.user.handle), creator);
      client.invalidateQueries({ queryKey: crk.all });
      client.invalidateQueries({ queryKey: ["channels"] });
    },
  });
}
