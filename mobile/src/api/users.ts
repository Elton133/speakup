import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { qk } from "./keys";
import type { ApiAuthor, ApiProfile, UserPage } from "./types";

export function useProfile(handle: string | undefined) {
  return useQuery({
    queryKey: qk.profile(handle ?? ""),
    queryFn: () => api<{ profile: ApiProfile }>(`/users/${handle}`),
    enabled: Boolean(handle),
    select: (data) => data.profile,
  });
}

/**
 * By id. Navigation carries ids rather than handles, because a handle can be
 * changed out from under a link and an id cannot.
 */
export function useProfileById(id: string | undefined) {
  return useQuery({
    queryKey: qk.profile(id ?? ""),
    queryFn: () => api<{ profile: ApiProfile }>(`/users/by-id/${id}`),
    enabled: Boolean(id),
    select: (data) => data.profile,
  });
}

/** The signed-in user's own profile, in the same shape as anyone else's. */
export function useMyProfile(enabled = true) {
  return useQuery({
    queryKey: qk.profile("me"),
    queryFn: () => api<{ profile: ApiProfile }>("/users/me/profile"),
    enabled,
    select: (data) => data.profile,
  });
}

function userList(key: readonly unknown[], path: string, enabled: boolean) {
  return {
    queryKey: key,
    queryFn: ({ pageParam }: { pageParam?: string }) =>
      api<UserPage>(path, { params: { limit: 20, cursor: pageParam } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: UserPage) => last.nextCursor ?? undefined,
    enabled,
  };
}

export function useFollowers(handle: string | undefined) {
  return useInfiniteQuery(
    userList(qk.followers(handle ?? ""), `/users/${handle}/followers`, Boolean(handle)),
  );
}

export function useFollowing(handle: string | undefined) {
  return useInfiniteQuery(
    userList(qk.following(handle ?? ""), `/users/${handle}/following`, Boolean(handle)),
  );
}

/**
 * Follow and unfollow in one mutation, optimistic on the profile being viewed.
 *
 * The follower count moves with the button because the two sit next to each
 * other on screen — a button that flips instantly above a count that waits for
 * the network reads as a bug.
 */
export function useToggleFollow() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, on }: { userId: string; handle: string; on: boolean }) =>
      api<void>(`/users/${userId}/follow`, { method: on ? "POST" : "DELETE" }),
    onMutate: async ({ handle, on }) => {
      await client.cancelQueries({ queryKey: qk.profile(handle) });
      const previous = client.getQueryData<{ profile: ApiProfile }>(qk.profile(handle));
      client.setQueryData<{ profile: ApiProfile }>(qk.profile(handle), (data) =>
        !data || data.profile.viewer?.isFollowing === on
          ? data
          : {
              profile: {
                ...data.profile,
                counts: {
                  ...data.profile.counts,
                  followers: Math.max(0, data.profile.counts.followers + (on ? 1 : -1)),
                },
                viewer: data.profile.viewer
                  ? { ...data.profile.viewer, isFollowing: on }
                  : null,
              },
            },
      );
      return { previous, handle };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) client.setQueryData(qk.profile(context.handle), context.previous);
    },
    onSuccess: () => {
      // Following someone changes what the feed contains, and both parties'
      // counts. Neither can be derived locally, so both are refetched.
      client.invalidateQueries({ queryKey: qk.feed() });
      client.invalidateQueries({ queryKey: qk.profile("me") });
    },
  });
}

export type SuggestedPerson = ApiAuthor & {
  followedByYourFollows: number;
  followers?: number;
  friends?: number;
  /** Why they're suggested: "follows you", "2 friends in common", "new to forooms"… */
  reason?: string | null;
};

/**
 * Who to meet: people who follow you, friends of friends, people in your
 * forooms and circles, active voices, then new members. `limit` (max 30):
 * the rails take a few, Make friends a deck of 20.
 */
export function useSuggestedPeople(enabled = true, limit = 8) {
  return useQuery({
    queryKey: ["users", "suggested", limit] as const,
    queryFn: () => api<{ people: SuggestedPerson[] }>(`/users/suggested?limit=${limit}`),
    enabled,
    select: (data) => data.people,
    staleTime: 5 * 60_000,
  });
}

/** "Not now" in Make friends: they're left out of your suggestions for 30 days. */
export function usePassPerson() {
  return useMutation({
    mutationFn: (userId: string) => api(`/users/${userId}/pass`, { method: "POST" }),
  });
}

export type Invites = { handle: string; joined: number; goal: number; earlyAccess: boolean };

/** Your invite link's progress: how many friends joined through it. */
export function useInvites(enabled = true) {
  return useQuery({
    queryKey: ["users", "invites"] as const,
    queryFn: () => api<Invites>("/users/me/invites"),
    enabled,
  });
}

export type RecentPerson = ApiAuthor & { postedAt: string; profileCard?: string | null; coverUrl?: string | null };

/** People you follow who posted in the last two days, most recent first. */
export function useFollowingRecent(enabled = true) {
  return useQuery({
    queryKey: ["users", "following", "recent"] as const,
    queryFn: () => api<{ people: RecentPerson[] }>("/users/me/following/recent"),
    select: (data) => data.people,
    enabled,
    staleTime: 60_000,
  });
}

/**
 * Whether a username is free right now (the sign-up lookup). Your own current
 * one reads as taken, so check that before calling.
 */
export async function isHandleAvailable(handle: string) {
  const { available } = await api<{ suggestions: string[]; available?: boolean }>("/auth/handles", { params: { handle } });
  return Boolean(available);
}
