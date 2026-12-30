"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { api, useSession } from "./forooms-api";
import { getTodayKey, getTodaysPrompt, type DailyPrompt } from "./daily-prompts";
import type { Author, PostPage } from "./types";

/**
 * Home's daily things, the same as the app's (mobile/src/api/daily.ts,
 * users.ts useFollowingRecent, forums.ts useLiveRooms): today's question and
 * its answers, people you follow who posted lately, busy foroom rooms, the
 * "new posts" check and the Today on forooms streak (this browser only).
 */

/* ------------------------------------------------------ today's question ---- */

export const ANSWER_MAX = 280;

export type DailyQuestion = { id: string; text: string; date: string; answerCount: number };
export type DailyAnswer = { id: string; author: Author; body: string; createdAt: string; likes: number; viewerLiked: boolean };
type TodayResponse = { question: DailyQuestion; myAnswer: DailyAnswer | null };
type AnswersPage = { answers: DailyAnswer[]; nextCursor: string | null };

function useViewer() {
  const s = useSession();
  return { ready: s.status !== "loading", who: s.user?.id ?? "anon" };
}

const dailyKeys = {
  today: (who: string) => ["daily", "today", who] as const,
  answers: (questionId: string, who: string) => ["daily", "answers", questionId, who] as const,
};

/** Today's question, and your answer if you gave one. */
export function useTodayQuestion() {
  const v = useViewer();
  return useQuery({
    queryKey: dailyKeys.today(v.who),
    enabled: v.ready,
    queryFn: () => api<TodayResponse>("/daily/question"),
    staleTime: 60_000,
  });
}

/** Everyone's answers, newest first, 30 a page. */
export function useAnswers(questionId: string | undefined) {
  const v = useViewer();
  return useInfiniteQuery({
    queryKey: dailyKeys.answers(questionId ?? "", v.who),
    enabled: Boolean(questionId) && v.ready,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<AnswersPage>(`/daily/question/${questionId}/answers${pageParam ? `?cursor=${pageParam}` : ""}`),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function flattenAnswers(data: InfiniteData<AnswersPage> | undefined) {
  const seen = new Set<string>();
  return (data?.pages.flatMap((p) => p.answers) ?? []).filter((a) => !seen.has(a.id) && seen.add(a.id));
}

export function useAnswerQuestion() {
  const client = useQueryClient();
  const v = useViewer();
  return useMutation({
    mutationFn: ({ questionId, body }: { questionId: string; body: string }) =>
      api<{ answer: DailyAnswer; moderation: { status: "live" | "held"; crisis: boolean } }>(`/daily/question/${questionId}/answers`, {
        method: "POST",
        json: { body },
      }),
    onSuccess: ({ answer, moderation }) => {
      client.setQueryData<TodayResponse>(dailyKeys.today(v.who), (prev) =>
        prev
          ? { question: { ...prev.question, answerCount: prev.question.answerCount + (moderation.status === "live" ? 1 : 0) }, myAnswer: answer }
          : prev,
      );
      void client.invalidateQueries({ queryKey: ["daily", "answers"] });
    },
  });
}

/** Likes an answer (or takes it back) at once; undoes it if the server says no. */
export function useToggleAnswerLike() {
  const client = useQueryClient();
  const apply = (id: string, on: boolean) => {
    const one = (a: DailyAnswer) =>
      a.id !== id || a.viewerLiked === on ? a : { ...a, viewerLiked: on, likes: Math.max(0, a.likes + (on ? 1 : -1)) };
    client.setQueriesData<InfiniteData<AnswersPage>>({ queryKey: ["daily", "answers"] }, (d) =>
      d ? { ...d, pages: d.pages.map((p) => ({ ...p, answers: p.answers.map(one) })) } : d,
    );
    client.setQueriesData<TodayResponse>({ queryKey: ["daily", "today"] }, (d) => (d?.myAnswer ? { ...d, myAnswer: one(d.myAnswer) } : d));
  };
  return useMutation({
    mutationFn: ({ answerId, on }: { answerId: string; on: boolean }) =>
      api<void>(`/daily/answers/${answerId}/like`, { method: on ? "POST" : "DELETE" }),
    onMutate: ({ answerId, on }) => apply(answerId, on),
    onError: (_e, { answerId, on }) => apply(answerId, !on),
  });
}

/* --------------------------------------------------------------- moments ---- */

export type RecentPerson = Author & { postedAt: string; profileCard?: string | null; coverUrl?: string | null };

/** People you follow who posted in the last two days, most recent first. */
export function useFollowingRecent() {
  const s = useSession();
  return useQuery({
    queryKey: ["users", "following", "recent", s.user?.id ?? "anon"] as const,
    enabled: s.status === "signedIn",
    queryFn: () => api<{ people: RecentPerson[] }>("/users/me/following/recent"),
    select: (d) => d.people,
    staleTime: 60_000,
  });
}

/* ------------------------------------------------------ busy foroom rooms ---- */

export type BusyRoom = {
  id: string;
  name: string;
  access: "everyone" | "members";
  here: number;
  lastMessageAt: string | null;
  people: Author[];
  forum: { id: string; name: string; avatarUrl: string | null; coverUrl?: string | null; memberCount: number; joined: boolean };
};

/** Foroom rooms with people in them now (or talking in the last half hour), busiest first. */
export function useBusyRooms() {
  const v = useViewer();
  return useQuery({
    queryKey: ["forums", "rooms", "live", v.who] as const,
    enabled: v.ready,
    queryFn: () => api<{ rooms: BusyRoom[] }>("/forums/rooms/live"),
    select: (d) => d.rooms,
    refetchInterval: 30_000,
  });
}

/* -------------------------------------------------------------- new posts ---- */

/** The newest post's id (in a topic, or anywhere), checked once a minute. */
export function useNewestPostId(topic: string | null, enabled = true) {
  const q = useQuery({
    queryKey: ["feed-check", topic ?? "all"] as const,
    enabled,
    queryFn: () => api<PostPage>(`/posts/explore?limit=1${topic ? `&topic=${encodeURIComponent(topic)}` : ""}`),
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    staleTime: 0,
  });
  return q.data?.posts[0]?.id ?? null;
}

/* ------------------------------------------------------ today on forooms ---- */

const DONE_PREFIX = "forooms.today.done.";
const CARRY_PREFIX = "forooms.today.take.";
const CHANGED = "forooms:today";

function dayKey(daysAgo: number) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return getTodayKey(d);
}

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** "days:doneToday", so the snapshot is a stable string. */
function streakSnapshot() {
  const doneToday = read(DONE_PREFIX + dayKey(0)) === "true";
  let days = 0;
  for (let i = doneToday ? 0 : 1; i < 366 && read(DONE_PREFIX + dayKey(i)) === "true"; i++) days++;
  return `${days}:${doneToday ? 1 : 0}`;
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

export type LightStreak = { days: number; doneToday: boolean };

/**
 * Today on forooms' streak: unbroken days ending today, or yesterday while
 * today is still open. Kept in this browser, like the app keeps it on the phone.
 */
export function useLightStreak(): LightStreak {
  const snap = useSyncExternalStore(subscribe, streakSnapshot, () => "0:0");
  const [days, done] = snap.split(":");
  return { days: Number(days), doneToday: done === "1" };
}

/** Marks today done and keeps what was written, for coming back later in the day. */
export function completeToday(take: string) {
  try {
    localStorage.setItem(DONE_PREFIX + dayKey(0), "true");
    localStorage.setItem(CARRY_PREFIX + dayKey(0), take);
    // Old takes aren't needed once the day is over.
    for (let i = 1; i < 8; i++) localStorage.removeItem(CARRY_PREFIX + dayKey(i));
  } catch {
    /* private mode: the streak just won't stick */
  }
  window.dispatchEvent(new Event(CHANGED));
}

function todaysTake() {
  return read(CARRY_PREFIX + dayKey(0)) ?? "";
}

const never = () => () => undefined;

/** What you wrote earlier today ("" on the server and at first paint). */
export function useTodaysTake() {
  return useSyncExternalStore(never, todaysTake, () => "");
}

/**
 * The day's prompt, by this device's calendar. Null while the server renders
 * (it may be a different day there), so the page never disagrees with itself.
 */
export function useTodaysPrompt(): DailyPrompt | null {
  return useSyncExternalStore(never, getTodaysPrompt, () => null);
}
