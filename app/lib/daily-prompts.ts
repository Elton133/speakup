/**
 * Ported from the app (mobile/src/data/daily-prompts.ts); keep the two in
 * step so everyone sees the same prompt on the same day, on any device.
 *
 * Today on forooms: one prompt a day, rotating through the twenty topics.
 * The prompt is something to think about for a minute and, if you want, to
 * say out loud in a post. Everyone sees the same prompt on the same day.
 */
export type DailyPrompt = {
  id: string;
  topic: string;
  /** The question itself. Short enough to read at a glance. */
  prompt: string;
  /** One line of context under the prompt. */
  nudge: string;
};

const PROMPTS: DailyPrompt[] = [
  { id: "money-first-lesson", topic: "Money & Finance", prompt: "What's the best money lesson nobody taught you at school?", nudge: "The one you learned the hard way counts double." },
  { id: "rel-small-things", topic: "Relationships & Love", prompt: "What small thing makes you feel most cared for?", nudge: "Not the grand gestures. The everyday ones." },
  { id: "politics-one-change", topic: "Politics & Governance", prompt: "If you could change one law tomorrow, which would it be?", nudge: "Say why, and who it would help." },
  { id: "tech-cant-live", topic: "Technology & Innovation", prompt: "Which app would you delete if you could only keep five?", nudge: "And which one would survive no matter what?" },
  { id: "family-tradition", topic: "Family & Parenting", prompt: "What family habit do you want to pass on, and which one stops with you?", nudge: "Every family has both." },
  { id: "health-reset", topic: "Health & Well-being", prompt: "What do you do when you need to reset?", nudge: "A walk, a nap, a playlist — what works for you?" },
  { id: "work-best-boss", topic: "Work & Career", prompt: "What did your best boss do differently?", nudge: "Or your worst. Both teach something." },
  { id: "culture-keep", topic: "Culture & Traditions", prompt: "Which tradition from home do you miss most?", nudge: "Food, festivals, the way people greet each other…" },
  { id: "edu-learned-late", topic: "Education & Learning", prompt: "What's something you only understood as an adult?", nudge: "School tried. Life finished the job." },
  { id: "faith-question", topic: "Religion & Spirituality", prompt: "What question about belief do you keep coming back to?", nudge: "Doubts and convictions are both welcome here." },
  { id: "behaviour-why", topic: "Human Behaviour", prompt: "Why do people find it so hard to say sorry?", nudge: "Think of the last time you said it, or didn't." },
  { id: "society-fix", topic: "Society & Social Issues", prompt: "What problem in your community deserves more attention?", nudge: "Name it, and one thing that would help." },
  { id: "law-fair", topic: "Law, Justice & Rights", prompt: "Is it ever right to break an unfair rule?", nudge: "Where do you draw the line?" },
  { id: "biz-first-idea", topic: "Business & Entrepreneurship", prompt: "What business would you start with ₵1,000?", nudge: "Be specific. What's the first thing you'd buy?" },
  { id: "growth-habit", topic: "Personal Development", prompt: "What habit changed your life the most?", nudge: "Big or small, how long did it take to stick?" },
  { id: "env-waste", topic: "Environment & Nature", prompt: "What's one thing you've stopped throwing away?", nudge: "Small changes add up when everyone makes them." },
  { id: "sports-goat", topic: "Sports & Recreation", prompt: "Who's the greatest athlete you've watched live or on TV?", nudge: "Defend your pick." },
  { id: "media-rewatch", topic: "Entertainment & Media", prompt: "What film or show could you watch again and again?", nudge: "What keeps pulling you back?" },
  { id: "philo-good-life", topic: "Philosophy & Morality", prompt: "What does a good life look like to you?", nudge: "Not a perfect one. A good one." },
  { id: "history-moment", topic: "History & World Affairs", prompt: "Which moment in history would you go back to witness?", nudge: "And what would you hope to see?" },
  { id: "money-save-spend", topic: "Money & Finance", prompt: "Are you a saver or a spender, and has it ever cost you?", nudge: "Be honest. Nobody's checking your account." },
  { id: "rel-advice", topic: "Relationships & Love", prompt: "What relationship advice turned out to be wrong?", nudge: "And what would you tell someone instead?" },
  { id: "tech-ai", topic: "Technology & Innovation", prompt: "What's one job you think AI should never do?", nudge: "Why should a person always be the one doing it?" },
  { id: "family-parents", topic: "Family & Parenting", prompt: "What did your parents get right that you only see now?", nudge: "Credit where it's due." },
  { id: "work-dream", topic: "Work & Career", prompt: "What job did you want as a child, and how close did you get?", nudge: "Some dreams change. Some just wait." },
  { id: "growth-advice", topic: "Personal Development", prompt: "What would you tell yourself five years ago?", nudge: "One sentence. Make it count." },
  { id: "society-phones", topic: "Society & Social Issues", prompt: "Are phones making us closer or further apart?", nudge: "Think of the last dinner you had with friends." },
  { id: "philo-honesty", topic: "Philosophy & Morality", prompt: "Is a kind lie better than a hard truth?", nudge: "Give an example where you had to choose." },
];

/** A local calendar day as "YYYY-MM-DD". Streaks and completion are keyed by it. */
export function getTodayKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodaysPrompt(date = new Date()): DailyPrompt {
  const dayOfYear = Math.floor(
    (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
      Date.UTC(date.getFullYear(), 0, 0)) /
      86_400_000,
  );
  return PROMPTS[dayOfYear % PROMPTS.length]!;
}
