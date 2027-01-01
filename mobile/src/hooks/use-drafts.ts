import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Post drafts, kept on this phone, one list per account. Words and choices
 * only: photos, videos and voice notes are not kept (they live in the
 * phone's temporary files, which the system may clear).
 */
export type PostDraft = {
  id: string;
  /** One entry per card, in order. */
  cards: string[];
  topic: string | null;
  card: string | null;
  format: string;
  audience: string;
  anonymous: boolean;
  pollOptions: string[];
  pollDays: number;
  updatedAt: number;
};

const MAX_DRAFTS = 20;
const keyFor = (userId: string) => `forooms.drafts.v1.${userId}`;

async function read(userId: string): Promise<PostDraft[]> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as PostDraft[]) : [];
  } catch {
    return [];
  }
}

export function useDrafts(userId: string | null | undefined) {
  const [drafts, setDrafts] = useState<PostDraft[]>([]);
  // Writes run one after another, so a quick save then delete can't cross.
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    if (!userId) return;
    let live = true;
    void read(userId).then((list) => {
      if (live) setDrafts(list);
    });
    return () => {
      live = false;
    };
  }, [userId]);

  const update = useCallback(
    (change: (list: PostDraft[]) => PostDraft[]) => {
      if (!userId) return;
      queue.current = queue.current.then(async () => {
        const next = change(await read(userId))
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .slice(0, MAX_DRAFTS);
        setDrafts(next);
        await AsyncStorage.setItem(keyFor(userId), JSON.stringify(next)).catch(() => undefined);
      });
    },
    [userId],
  );

  const save = useCallback(
    (draft: PostDraft) => update((list) => [draft, ...list.filter((d) => d.id !== draft.id)]),
    [update],
  );
  const remove = useCallback(
    (id: string) => update((list) => list.filter((d) => d.id !== id)),
    [update],
  );

  return { drafts: userId ? drafts : [], save, remove };
}

/** True when a draft holds nothing worth keeping. */
export function isEmptyDraft(d: Pick<PostDraft, "cards" | "pollOptions">) {
  return !d.cards.some((c) => c.trim()) && !d.pollOptions.some((o) => o.trim());
}
