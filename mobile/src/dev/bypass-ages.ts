import type { ApiAuthor } from "@/api/types";
import {
  ageGroupFromBirthYear,
  type AgeGroup,
  type AgePreview,
  type KidsBadge,
  type KidsToday,
} from "@/api/ages";

type Reply = { status: number; data?: unknown };

/* ---------------------------------------------------------------- state ---- */

/**
 * The demo account's space, remembered until reload. It starts as a young
 * adult so the full app is what opens by default.
 */
const state: {
  ageGroup: AgeGroup;
  /** Kids only: when the pretend grown-up "approves". 0 = already approved. */
  approveAt: number;
  stars: number;
  completed: Set<string>;
} = {
  ageGroup: "young_adults",
  approveAt: 0,
  stars: 12,
  completed: new Set(),
};

/** How long the pretend grown-up takes to tap "Approve" in their email. */
const APPROVAL_DELAY_MS = 6000;

/**
 * Writes the age fields onto the shared demo user, so every response that
 * carries it — /auth/*, GET and PATCH /users/me — reports the current space.
 */
function sync(me: ApiAuthor) {
  const target = me as ApiAuthor & { ageGroup?: AgeGroup; parentApproved?: boolean };
  target.ageGroup = state.ageGroup;
  if (state.ageGroup === "kids") target.parentApproved = Date.now() >= state.approveAt;
  else delete target.parentApproved;
}

/* -------------------------------------------------------------- content ---- */

const BADGES: Omit<KidsBadge, "earned">[] = [
  { id: "first-star", label: "First star", color: "sun", shape: "star" },
  { id: "noticer", label: "Noticer", color: "sky", shape: "eye" },
  { id: "kind-heart", label: "Kind heart", color: "pink", shape: "heart" },
  { id: "brave", label: "Brave", color: "orange", shape: "shield" },
  { id: "quiz-whiz", label: "Quiz whiz", color: "grape", shape: "spark" },
];

function earned(id: string) {
  switch (id) {
    case "first-star":
      return state.stars > 0;
    case "noticer":
      return state.completed.has("info-ads");
    case "kind-heart":
      return state.completed.has("story-lunch");
    case "quiz-whiz":
      return state.completed.has("quiz-screens");
    case "brave":
      return state.completed.size >= 3;
    default:
      return false;
  }
}

function today(): KidsToday {
  return {
    date: new Date().toISOString().slice(0, 10),
    stars: state.stars,
    completed: [...state.completed],
    badges: BADGES.map((b) => ({ ...b, earned: earned(b.id) })),
    infographic: {
      id: "info-ads",
      title: "What is an ad trying to make you feel?",
      subtitle: "Become an ad detective",
      color: "sky",
      stars: 3,
      steps: [
        {
          title: "Ads are everywhere",
          body: "Kids can see this many ads in just one day.",
          visual: "big-number",
          data: { value: 300, suffix: "+", caption: "ads a day, on screens, signs and packets" },
        },
        {
          title: "Where do you see them?",
          body: "Here is where ads find kids most.",
          visual: "bars",
          data: {
            items: [
              { label: "Videos", value: 90, color: "coral" },
              { label: "Games", value: 70, color: "grape" },
              { label: "TV", value: 55, color: "sky" },
              { label: "Shops", value: 35, color: "mint" },
            ],
            max: 100,
            unit: "%",
          },
        },
        {
          title: "How an ad works",
          visual: "steps",
          data: {
            items: [
              "It grabs your eyes with colour and noise",
              "It shows happy, cool people",
              "It whispers: you need this to feel like them",
              "It asks you to buy, tap or nag",
            ],
          },
        },
        {
          title: "What it says vs what is true",
          visual: "compare",
          data: {
            left: { label: "The ad says", points: ["You'll be popular", "You'll be happy", "Everyone has one"] },
            right: { label: "The truth", points: ["Friends like YOU", "Happy comes from people", "Lots of kids don't"] },
          },
        },
        {
          title: "Your detective checklist",
          body: "Tap each one next time you see an ad.",
          visual: "checklist",
          data: {
            items: ["Who made this?", "What do they want me to do?", "How is it making me feel?", "Do I really need it?"],
          },
        },
      ],
    },
    story: {
      id: "story-lunch",
      title: "Mia and the empty seat",
      value: "Kindness",
      color: "pink",
      stars: 3,
      pages: [
        { scene: "sunrise", text: "It was Mia's first day at a brand-new school." },
        { scene: "rain", text: "At lunch, every table was full of friends. Mia's tummy felt wobbly." },
        { scene: "screen", text: "Some kids were laughing at a video. Nobody looked up." },
        { scene: "friends", text: "Then Sam slid over and said, “There's room here. Want to sit with us?”" },
        { scene: "heart", text: "Mia smiled the biggest smile. One small kind thing made the whole day bright." },
      ],
      wonder: "Who could you save a seat for this week?",
    },
    quiz: {
      id: "quiz-screens",
      title: "Screens and your brain",
      color: "mint",
      starsPerQuestion: 2,
      questions: [
        {
          prompt: "Why do videos play the next one by themselves?",
          answers: ["To keep you watching longer", "Because they love you", "It's an accident"],
          correct: 0,
          why: "Apps are built to keep you watching. You get to decide when to stop!",
        },
        {
          prompt: "You feel grumpy after lots of screen time. What helps?",
          answers: ["One more game", "Go play or talk to someone", "Watch it louder"],
          correct: 1,
          why: "Moving and talking to people help your brain feel good again.",
        },
        {
          prompt: "A cartoon makes a mean joke look funny. What can you ask?",
          answers: ["Is it kind?", "How do I copy it?", "Nothing"],
          correct: 0,
          why: "Shows can make unkind things look cool. Asking “is it kind?” is a superpower.",
        },
        {
          prompt: "Someone online you don't know asks for your photo. You…",
          answers: ["Send it fast", "Tell a grown-up you trust", "Keep it a secret"],
          correct: 1,
          why: "Always tell a grown-up. You never get in trouble for telling.",
        },
      ],
    },
  };
}

/* --------------------------------------------------------------- routes ---- */

/** Sample data for the ages endpoints (dev bypass only). */
export function agesRoute(
  method: string,
  path: string,
  body: unknown,
  params: Record<string, unknown>,
  me: ApiAuthor,
  people: ApiAuthor[],
): Reply | null {
  void params;
  void people;

  // Sign-up decides the space from the birth year. The shared handler in
  // bypass.ts still builds the response; this only sets the state it reads.
  if (method === "post" && path === "/auth/register") {
    const input = (body ?? {}) as { birthYear?: number };
    if (typeof input.birthYear === "number") {
      state.ageGroup = ageGroupFromBirthYear(input.birthYear);
      state.approveAt = state.ageGroup === "kids" ? Date.now() + APPROVAL_DELAY_MS : 0;
    }
  }

  // Runs on every request so any response carrying the demo user is current.
  sync(me);

  if (method === "post" && path === "/dev/age-preview") {
    const { preview } = (body ?? {}) as { preview?: AgePreview };
    if (preview === "kids_waiting") {
      state.ageGroup = "kids";
      state.approveAt = Date.now() + APPROVAL_DELAY_MS;
    } else if (preview) {
      state.ageGroup = preview;
      state.approveAt = 0;
    }
    sync(me);
    return { status: 204 };
  }

  if (!path.startsWith("/kids/")) return null;
  if (state.ageGroup !== "kids") {
    return { status: 403, data: { error: { code: "forbidden", message: "Kids content is for kids accounts." } } };
  }

  if (method === "post" && path === "/kids/parent-consent") {
    // A fresh request: the pretend grown-up approves a few seconds later.
    if (Date.now() < state.approveAt) state.approveAt = Date.now() + APPROVAL_DELAY_MS / 2;
    return { status: 204 };
  }
  if (method === "get" && path === "/kids/today") return { status: 200, data: today() };
  if (method === "post" && path === "/kids/progress") {
    const { itemId, stars } = (body ?? {}) as { itemId?: string; stars?: number };
    if (itemId && !state.completed.has(itemId)) {
      state.completed.add(itemId);
      state.stars += Math.max(0, Math.min(10, Number(stars) || 0));
    }
    return { status: 204 };
  }
  return null;
}
