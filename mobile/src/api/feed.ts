import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

type FeedSettings = { personalized: boolean; interests: string[] };

const settingsKey = ["feed", "settings"] as const;

/** The server keeps at most this many followed topics. */
export const MAX_INTERESTS = 12;

/** Topics are stored lowercased on the server; compare the same way. */
export const interestKey = (topic: string) => topic.trim().toLowerCase();

export function useFeedSettings(enabled = true) {
  return useQuery({
    queryKey: settingsKey,
    queryFn: () => api<FeedSettings>("/feed/settings"),
    enabled,
  });
}

/**
 * Follow or unfollow one topic. Interests are saved as a whole list, so this
 * reads the cached list, changes one entry and writes the list back.
 */
export function useToggleInterest() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ topic, on }: { topic: string; on: boolean }) => {
      const current = client.getQueryData<FeedSettings>(settingsKey)?.interests ?? [];
      const key = interestKey(topic);
      const next = on ? [...new Set([...current, key])] : current.filter((t) => t !== key);
      await api("/feed/interests", { method: "PUT", data: { topics: next } });
      return next;
    },
    onSuccess: (interests) => {
      client.setQueryData<FeedSettings>(settingsKey, (old) => ({
        personalized: old?.personalized ?? true,
        interests,
      }));
    },
  });
}
