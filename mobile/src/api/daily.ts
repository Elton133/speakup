/**
 * Today's question: one prompt for everyone each day. You answer, then see
 * what everyone else said.
 *
 * Server contract (not built yet; the dev bypass answers from
 * `src/dev/bypass-daily.ts`):
 *
 *   GET    /daily/question
 *          → { question: DailyQuestion, myAnswer: DailyAnswer | null }
 *   GET    /daily/question/:id/answers?cursor=
 *          → { answers: DailyAnswer[], nextCursor: string | null }
 *          Newest first. Excludes nothing: the client pins the viewer's own
 *          answer on top and drops its duplicate from the list.
 *   POST   /daily/question/:id/answers { body }   (body: 1–280 chars)
 *          → { answer: DailyAnswer }   409 if already answered.
 *   POST   /daily/answers/:id/like  → 204
 *   DELETE /daily/answers/:id/like  → 204
 *
 *   DailyQuestion = { id, text, date: "YYYY-MM-DD", answerCount }
 *   DailyAnswer   = { id, author: ApiAuthor, body, createdAt, likes, viewerLiked }
 *
 * `:id` may also be the literal "today", meaning the current question.
 */
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { ApiAuthor } from "./types";

export const ANSWER_MAX = 280;

export type DailyQuestion = {
  id: string;
  text: string;
  /** The day it belongs to, `YYYY-MM-DD`. */
  date: string;
  answerCount: number;
};

export type DailyAnswer = {
  id: string;
  author: ApiAuthor;
  body: string;
  createdAt: string;
  likes: number;
  viewerLiked: boolean;
};

export type TodayQuestionResponse = { question: DailyQuestion; myAnswer: DailyAnswer | null };
export type AnswersPage = { answers: DailyAnswer[]; nextCursor: string | null };

export const dailyKeys = {
  all: ["daily"] as const,
  today: () => ["daily", "today"] as const,
  answers: (questionId: string) => ["daily", "answers", questionId] as const,
};

export function useTodayQuestion() {
  return useQuery({
    queryKey: dailyKeys.today(),
    queryFn: () => api<TodayQuestionResponse>("/daily/question"),
    staleTime: 60_000,
  });
}

export function useAnswers(questionId: string | undefined, enabled = true) {
  return useInfiniteQuery({
    queryKey: dailyKeys.answers(questionId ?? ""),
    enabled: Boolean(questionId) && enabled,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      api<AnswersPage>(`/daily/question/${questionId}/answers`, {
        params: pageParam ? { cursor: pageParam } : undefined,
      }),
    getNextPageParam: (last) => last.nextCursor,
  });
}

export function flattenAnswers(data: InfiniteData<AnswersPage> | undefined) {
  return data?.pages.flatMap((page) => page.answers) ?? [];
}

export function useAnswerQuestion() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ questionId, body }: { questionId: string; body: string }) =>
      api<{ answer: DailyAnswer }>(`/daily/question/${questionId}/answers`, {
        method: "POST",
        data: { body },
      }),
    onSuccess: ({ answer }, { questionId }) => {
      client.setQueryData<TodayQuestionResponse>(dailyKeys.today(), (prev) =>
        prev
          ? {
              question: { ...prev.question, answerCount: prev.question.answerCount + 1 },
              myAnswer: answer,
            }
          : prev,
      );
      client.invalidateQueries({ queryKey: dailyKeys.answers(questionId) });
    },
  });
}

/** Rewrites one answer wherever it is cached: the list pages and `myAnswer`. */
function patchAnswer(
  client: ReturnType<typeof useQueryClient>,
  answerId: string,
  update: (a: DailyAnswer) => DailyAnswer,
) {
  const one = (a: DailyAnswer) => (a.id === answerId ? update(a) : a);
  client.setQueriesData<InfiniteData<AnswersPage>>(
    { queryKey: ["daily", "answers"] },
    (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({ ...page, answers: page.answers.map(one) })),
      },
  );
  client.setQueryData<TodayQuestionResponse>(dailyKeys.today(), (prev) =>
    prev?.myAnswer ? { ...prev, myAnswer: one(prev.myAnswer) } : prev,
  );
}

export function useToggleAnswerLike() {
  const client = useQueryClient();
  const apply = (id: string, on: boolean) =>
    patchAnswer(client, id, (a) =>
      a.viewerLiked === on ? a : { ...a, viewerLiked: on, likes: Math.max(0, a.likes + (on ? 1 : -1)) },
    );
  return useMutation({
    mutationFn: ({ answerId, on }: { answerId: string; on: boolean }) =>
      api<void>(`/daily/answers/${answerId}/like`, { method: on ? "POST" : "DELETE" }),
    onMutate: ({ answerId, on }) => apply(answerId, on),
    onError: (_error, { answerId, on }) => apply(answerId, !on),
  });
}
