/**
 * Age-based spaces. Every account belongs to one age group, derived from the
 * birth year given at sign-up, and the app changes shape around it:
 *
 *   kids          under 13  A curated, playful world. No public posting, no
 *                           DMs, no strangers, no comments. Needs a parent.
 *   teens         13–17     The normal app with safer defaults: private
 *                           profile, DMs only from people you follow,
 *                           sensitive topics behind a gentle note.
 *   young_adults  18–25     The full app.
 *   adults        26+       The full app.
 *
 * Server contract (not built yet; the dev bypass answers from
 * `src/dev/bypass-ages.ts`):
 *
 *   POST /auth/register { …existing fields, birthYear: number, parentEmail?: string }
 *        parentEmail is required when birthYear puts the person under 13.
 *        The server derives ageGroup itself — never trust a client-sent one.
 *   GET  /users/me
 *        → { user: Me & { ageGroup: AgeGroup, parentApproved?: boolean } }
 *        parentApproved is present (and meaningful) only for kids.
 *   POST /kids/parent-consent { parentEmail } → 204
 *        (Re)sends the consent request to the grown-up.
 *   GET  /kids/today → KidsToday
 *        Today's adventure (one infographic, one story, one quiz) plus the
 *        child's stars, badges and what they already finished today.
 *   POST /kids/progress { itemId, stars } → 204
 *        Records a finished item. Idempotent per item per day; the server
 *        decides the real star award and badges.
 *
 * Kids endpoints must 403 for any account that is not ageGroup "kids", and
 * every social endpoint (posts, comments, DMs, follows, search) must 403 for
 * kids — hiding the screens on the client is not the protection.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export type AgeGroup = "kids" | "teens" | "young_adults" | "adults";

export const AGE_GROUPS: readonly AgeGroup[] = ["kids", "teens", "young_adults", "adults"];

/**
 * Age at the end of this calendar year — the most anyone born that year can
 * be. With only a year to go on, this errs toward the older group for a few
 * months; the server owns the real decision.
 */
export function ageFromBirthYear(birthYear: number, now = new Date()) {
  return now.getFullYear() - birthYear;
}

export function ageGroupFromBirthYear(birthYear: number, now = new Date()): AgeGroup {
  const age = ageFromBirthYear(birthYear, now);
  if (age < 13) return "kids";
  if (age < 18) return "teens";
  if (age < 26) return "young_adults";
  return "adults";
}

export const ageGroupLabel: Record<AgeGroup, string> = {
  kids: "Kids",
  teens: "Teens",
  young_adults: "Young adults",
  adults: "Adults",
};

export const ageGroupRange: Record<AgeGroup, string> = {
  kids: "Under 13",
  teens: "13 to 17",
  young_adults: "18 to 25",
  adults: "26 and over",
};

/** What each space protects, in plain words, for Settings → Your space. */
export const ageGroupProtections: Record<AgeGroup, string[]> = {
  kids: [
    "A grown-up approves the account",
    "No public posts, comments or messages",
    "No strangers: nobody can find or contact this account",
    "Only hand-picked stories, quizzes and explainers",
  ],
  teens: [
    "Your profile is private: people you approve see your posts",
    "Only people you follow can message you",
    "Sensitive topics show a gentle note before you open them",
    "Your profile carries a Teen badge so others know to be kind",
  ],
  young_adults: [
    "The full app: post, reply, message and join circles",
    "You choose who can find you and who can message you",
  ],
  adults: [
    "The full app: post, reply, message and join circles",
    "You choose who can find you and who can message you",
  ],
};

/* ----------------------------------------------------------- kids content ---- */

/** Bright card colours for the kids world. Kept here so mocks and UI agree. */
export type KidsColor = "sun" | "coral" | "mint" | "sky" | "grape" | "pink" | "orange";

export type InfographicStep =
  | {
      title: string;
      body?: string;
      visual: "bars";
      data: { items: { label: string; value: number; color?: KidsColor }[]; max?: number; unit?: string };
    }
  | { title: string; body?: string; visual: "steps"; data: { items: string[] } }
  | {
      title: string;
      body?: string;
      visual: "compare";
      data: { left: { label: string; points: string[] }; right: { label: string; points: string[] } };
    }
  | {
      title: string;
      body?: string;
      visual: "big-number";
      data: { value: number; prefix?: string; suffix?: string; caption: string };
    }
  | { title: string; body?: string; visual: "checklist"; data: { items: string[] } };

export type KidsInfographic = {
  id: string;
  title: string;
  subtitle: string;
  color: KidsColor;
  stars: number;
  steps: InfographicStep[];
};

export type StoryScene = "sunrise" | "rain" | "friends" | "screen" | "night" | "heart";

export type KidsStory = {
  id: string;
  title: string;
  /** The value this story is about: kindness, courage, telling the truth… */
  value: string;
  color: KidsColor;
  stars: number;
  pages: { text: string; scene: StoryScene }[];
  /** A question to think about at the end. */
  wonder: string;
};

export type KidsQuizQuestion = {
  prompt: string;
  answers: string[];
  correct: number;
  /** Shown after the right answer. */
  why: string;
};

export type KidsQuiz = {
  id: string;
  title: string;
  color: KidsColor;
  /** Stars for each question answered right on the first try. */
  starsPerQuestion: number;
  questions: KidsQuizQuestion[];
};

export type KidsBadge = {
  id: string;
  label: string;
  color: KidsColor;
  shape: "star" | "heart" | "eye" | "shield" | "spark";
  earned: boolean;
};

export type KidsToday = {
  date: string;
  stars: number;
  badges: KidsBadge[];
  /** Item ids already finished today. */
  completed: string[];
  infographic: KidsInfographic;
  story: KidsStory;
  quiz: KidsQuiz;
};

export const kidsKeys = { today: ["kids", "today"] as const };

export function useKidsToday() {
  return useQuery({
    queryKey: kidsKeys.today,
    queryFn: () => api<KidsToday>("/kids/today"),
  });
}

export function useKidsProgress() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { itemId: string; stars: number }) =>
      api<void>("/kids/progress", { method: "POST", data: input }),
    onSettled: () => qc.invalidateQueries({ queryKey: kidsKeys.today }),
  });
}

export function sendParentConsent(parentEmail: string) {
  return api<void>("/kids/parent-consent", { method: "POST", data: { parentEmail } });
}

/**
 * DEV BYPASS ONLY — not part of the server contract. Switches the demo account
 * between spaces so every one of them can be tried on one device.
 */
export type AgePreview = AgeGroup | "kids_waiting";

export function setDevAgePreview(preview: AgePreview) {
  return api<void>("/dev/age-preview", { method: "POST", data: { preview } });
}

export const DEV_AGE_PREVIEW = __DEV__ && process.env.EXPO_PUBLIC_DEV_BYPASS === "1";
