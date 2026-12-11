import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { fk, type Forum } from "./forums";
import type { ApiAuthor } from "./types";

/**
 * Forum invites: a shareable link that lands a friend on a forum's invite
 * screen, one tap from joining.
 *
 * Server contract (not built yet — the dev bypass answers these):
 *
 *   POST /forums/:id/invites        → { code, url }
 *   GET  /invites/:code             → { forum: Forum, invitedBy: ApiAuthor }
 *                                     404 when the code is unknown, 410 when it expired
 *   POST /invites/:code/accept      → { forumId }   (joins the forum; idempotent)
 *
 * `url` is the public web address, `${EXPO_PUBLIC_WEB_URL}/invite/<code>`,
 * which opens the app's `/invite/[code]` screen.
 */

export type ForumInvite = { code: string; url: string };
export type InviteDetails = { forum: Forum; invitedBy: ApiAuthor };

export const ik = {
  all: ["invites"] as const,
  invite: (code: string) => ["invites", code] as const,
};

/** Creates (or reuses) your invite link for a forum. */
export function useCreateInvite(forumId: string) {
  return useMutation({
    mutationFn: () =>
      api<ForumInvite>(`/forums/${encodeURIComponent(forumId)}/invites`, { method: "POST" }),
  });
}

/** What an invite code points at, for the landing screen. */
export function useInvite(code: string | undefined) {
  return useQuery({
    queryKey: ik.invite(code ?? ""),
    queryFn: () => api<InviteDetails>(`/invites/${encodeURIComponent(code ?? "")}`),
    enabled: Boolean(code),
    // A dead code stays dead; retrying only delays the friendly message.
    retry: false,
  });
}

/** Joins the forum behind an invite code. */
export function useAcceptInvite() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (code: string) =>
      api<{ forumId: string }>(`/invites/${encodeURIComponent(code)}/accept`, { method: "POST" }),
    onSuccess: (_data, code) => {
      client.invalidateQueries({ queryKey: fk.all });
      client.invalidateQueries({ queryKey: ik.invite(code) });
    },
  });
}
