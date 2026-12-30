import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { ApiAuthor, ApiPost } from "./types";

export type SearchPerson = ApiAuthor & { viewerFollowing: boolean };
export type SearchForoom = { id: string; name: string; description: string; avatarUrl: string | null; coverUrl?: string | null; memberCount: number; joined: boolean };
export type SearchCircle = { id: string; name: string; description: string; color: string; memberCount: number; joined: boolean };
export type SearchResults = {
  /** Public circles. Absent from servers that predate circle search. */
  circles?: SearchCircle[];
  /** Absent from servers that predate foroom search. */
  forums?: SearchForoom[];
  people: SearchPerson[];
  topics: { topic: string; count: number }[];
  posts: ApiPost[];
};

/**
 * GET /search: people by name or @handle (starts with), topics in use, and a
 * full-text search of posts. `type: "people"` asks for people only, for
 * live suggestions while typing.
 */
export function useSearch(q: string, type: "all" | "people" = "all") {
  const query = q.trim().replace(/^@/, "");
  return useQuery({
    queryKey: ["search", type, query.toLowerCase()],
    queryFn: () => api<SearchResults>("/search", { params: { q: query, type } }),
    enabled: query.length > 0,
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });
}
