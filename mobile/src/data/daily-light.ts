/**
 * A small curated rotation for Explore's "Open Scripture" panel.
 *
 * Deliberately inline rather than read through `@/lib/bible`: that module parses
 * the 7MB KJV dataset on first call, and Explore is a tab people land on
 * constantly. Tapping a verse opens the real chapter, which is the right moment
 * to pay that cost. Text is KJV, matching the bundled translation.
 */
export type DailyVerse = {
  book: string;
  chapter: number;
  verse: number;
  text: string;
};

export const DAILY_LIGHT: DailyVerse[] = [
  {
    book: "Psalms",
    chapter: 34,
    verse: 18,
    text: "The LORD is nigh unto them that are of a broken heart; and saveth such as be of a contrite spirit.",
  },
  {
    book: "John",
    chapter: 8,
    verse: 32,
    text: "And ye shall know the truth, and the truth shall make you free.",
  },
  {
    book: "Psalms",
    chapter: 139,
    verse: 12,
    text: "Yea, the darkness hideth not from thee; but the night shineth as the day: the darkness and the light are both alike to thee.",
  },
  {
    book: "Matthew",
    chapter: 5,
    verse: 14,
    text: "Ye are the light of the world. A city that is set on an hill cannot be hid.",
  },
  {
    book: "Isaiah",
    chapter: 43,
    verse: 2,
    text: "When thou passest through the waters, I will be with thee; and through the rivers, they shall not overflow thee.",
  },
  {
    book: "Romans",
    chapter: 8,
    verse: 38,
    text: "For I am persuaded, that neither death, nor life, nor angels, nor principalities, nor powers, nor things present, nor things to come,",
  },
  {
    book: "Psalms",
    chapter: 23,
    verse: 4,
    text: "Yea, though I walk through the valley of the shadow of death, I will fear no evil: for thou art with me.",
  },
  {
    book: "James",
    chapter: 5,
    verse: 16,
    text: "Confess your faults one to another, and pray one for another, that ye may be healed.",
  },
  {
    book: "Proverbs",
    chapter: 3,
    verse: 5,
    text: "Trust in the LORD with all thine heart; and lean not unto thine own understanding.",
  },
  {
    book: "2 Corinthians",
    chapter: 12,
    verse: 9,
    text: "My grace is sufficient for thee: for my strength is made perfect in weakness.",
  },
  {
    book: "Psalms",
    chapter: 147,
    verse: 3,
    text: "He healeth the broken in heart, and bindeth up their wounds.",
  },
  {
    book: "1 John",
    chapter: 1,
    verse: 7,
    text: "But if we walk in the light, as he is in the light, we have fellowship one with another.",
  },
  {
    book: "Isaiah",
    chapter: 40,
    verse: 31,
    text: "But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles.",
  },
  {
    book: "Philippians",
    chapter: 4,
    verse: 6,
    text: "Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God.",
  },
];

/** Stable within a calendar day, and the same for everyone that day. */
export function verseForToday(now: Date = new Date()): DailyVerse {
  const days = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
  return DAILY_LIGHT[days % DAILY_LIGHT.length];
}
