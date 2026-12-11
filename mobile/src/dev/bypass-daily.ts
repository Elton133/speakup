import type { DailyAnswer, DailyQuestion } from "@/api/daily";
import type { ApiAuthor } from "@/api/types";

type Reply = { status: number; data?: unknown };

const PAGE_SIZE = 20;

const SAMPLE_BODIES = [
  "A fitness app kept telling me I'd 'fallen behind'. Behind who, exactly?",
  "Every ad this week said I deserve more. Nobody said I might already have enough.",
  "A show made being cruel look like being honest. Those aren't the same.",
  "My feed decided I should be anxious about money. It worked for a day.",
  "That you're only interesting if you're busy. I'm trying a slow Saturday.",
  "A reality show sold the idea that love is a competition you win.",
  "Shopping apps: 'only 2 left!' My heart rate went up over socks.",
  "A podcast said 'protect your peace' in a way that meant 'cut everyone off'. Not sure I buy it.",
];

let question: DailyQuestion | null = null;
let answers: DailyAnswer[] = [];
let myAnswerId: string | null = null;
const liked = new Set<string>();

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function ensure(people: ApiAuthor[]) {
  const date = todayKey();
  if (question?.date === date) return;
  const minute = 60_000;
  answers = SAMPLE_BODIES.map((body, i) => ({
    id: `da-${date}-${i}`,
    author: people[i % people.length],
    body,
    createdAt: new Date(Date.now() - (i * 37 + 4) * minute).toISOString(),
    likes: [12, 4, 9, 2, 0, 7, 3, 1][i] ?? 0,
    viewerLiked: false,
  }));
  question = {
    id: `dq-${date}`,
    text: "What's one message a show or app pushed on you this week?",
    date,
    answerCount: answers.length,
  };
  myAnswerId = null;
  liked.clear();
}

const view = (a: DailyAnswer): DailyAnswer => ({ ...a, viewerLiked: liked.has(a.id) });

/** Sample data for the daily endpoints (dev bypass only). */
export function dailyRoute(
  method: string,
  path: string,
  body: unknown,
  params: Record<string, unknown>,
  me: ApiAuthor,
  people: ApiAuthor[],
): Reply | null {
  if (!path.startsWith("/daily/")) return null;
  ensure(people);
  const q = question!;
  const isToday = (id: string) => id === q.id || id === "today";
  let m: RegExpMatchArray | null;

  if (method === "get" && path === "/daily/question") {
    const mine = answers.find((a) => a.id === myAnswerId);
    return { status: 200, data: { question: q, myAnswer: mine ? view(mine) : null } };
  }

  if ((m = path.match(/^\/daily\/question\/([^/]+)\/answers$/))) {
    if (!isToday(m[1])) return { status: 404, data: { error: { code: "not_found", message: "No such question." } } };

    if (method === "get") {
      const start = Number(params.cursor ?? 0) || 0;
      const page = answers.slice(start, start + PAGE_SIZE).map(view);
      const next = start + PAGE_SIZE < answers.length ? String(start + PAGE_SIZE) : null;
      return { status: 200, data: { answers: page, nextCursor: next } };
    }

    if (method === "post") {
      if (myAnswerId) {
        return { status: 409, data: { error: { code: "conflict", message: "You've already answered today." } } };
      }
      const text = String((body as { body?: unknown } | null)?.body ?? "").trim();
      if (!text || text.length > 280) {
        return { status: 400, data: { error: { code: "invalid", message: "Answers are 1–280 characters." } } };
      }
      const answer: DailyAnswer = {
        id: `da-me-${Date.now()}`,
        author: me,
        body: text,
        createdAt: new Date().toISOString(),
        likes: 0,
        viewerLiked: false,
      };
      answers = [answer, ...answers];
      myAnswerId = answer.id;
      question = { ...q, answerCount: q.answerCount + 1 };
      return { status: 201, data: { answer } };
    }
  }

  if ((m = path.match(/^\/daily\/answers\/([^/]+)\/like$/))) {
    const id = m[1];
    const on = method === "post";
    if (!on && method !== "delete") return null;
    if (liked.has(id) !== on) {
      if (on) liked.add(id);
      else liked.delete(id);
      answers = answers.map((a) => (a.id === id ? { ...a, likes: Math.max(0, a.likes + (on ? 1 : -1)) } : a));
    }
    return { status: 204 };
  }

  return null;
}
