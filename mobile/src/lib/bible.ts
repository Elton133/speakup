import { POPULAR_SCRIPTURES } from "@/data/popular-scriptures";

type RawVerse = { book: string; chapter: string; verse: string; text: string };

export type ScriptureVerse = { book: string; chapter: number; verse: number; text: string };

export type ScriptureMatch = {
  id: string;
  reference: string;
  book: string;
  chapter: number;
  verse: number | null;
  snippet: string;
};

let verses: ScriptureVerse[] | null = null;
let paragraphs: Map<string, ScriptureVerse[]> | null = null;
let books: string[] | null = null;
let chapterCounts: Map<string, number> | null = null;
let warming: Promise<void> | null = null;

/** True once the dataset is parsed and indexed, so callers can skip the spinner. */
export function isScriptureReady() {
  return verses !== null;
}

/**
 * Parse and index the KJV.
 *
 * This is unavoidably blocking — a 7MB `JSON.parse` plus ~31k rows — so it must
 * never be called straight from render. Go through `warmScripture()` first and
 * show a loading state; that lets React paint before the thread is tied up.
 */
function load() {
  if (verses && paragraphs && books && chapterCounts)
    return { verses, paragraphs, books, chapterCounts };
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- deferred so the 7MB dataset only parses on first use.
  const raw: RawVerse[] = require("@/assets/bible/kjv.json");
  const allVerses: ScriptureVerse[] = new Array(raw.length);
  const allParagraphs = new Map<string, ScriptureVerse[]>();
  const allBooks: string[] = [];
  const counts = new Map<string, number>();
  const seenBooks = new Set<string>();
  for (let i = 0; i < raw.length; i++) {
    const r = raw[i];
    const chapter = Number(r.chapter);
    const v: ScriptureVerse = {
      book: r.book,
      chapter,
      verse: Number(r.verse),
      text: r.text.trim(),
    };
    allVerses[i] = v;
    const key = `${r.book} ${chapter}`;
    const group = allParagraphs.get(key);
    if (group) group.push(v);
    else allParagraphs.set(key, [v]);
    if (!seenBooks.has(r.book)) {
      seenBooks.add(r.book);
      allBooks.push(r.book);
    }
    // Chapter counts are indexed here rather than scanned per call.
    if ((counts.get(r.book) || 0) < chapter) counts.set(r.book, chapter);
  }
  verses = allVerses;
  paragraphs = allParagraphs;
  books = allBooks;
  chapterCounts = counts;
  return { verses, paragraphs, books, chapterCounts };
}

/**
 * Warm the dataset off the current frame. Awaiting this before touching any
 * lookup gives React a chance to render a loading state first, so a tap on a
 * chapter never lands on a frozen screen with no feedback.
 */
export function warmScripture(): Promise<void> {
  if (isScriptureReady()) return Promise.resolve();
  if (!warming) {
    warming = new Promise<void>((resolve) => {
      const run = () => {
        try {
          load();
        } finally {
          resolve();
        }
      };
      const idle = (globalThis as { requestIdleCallback?: (cb: () => void) => void })
        .requestIdleCallback;
      if (idle) idle(run);
      else setTimeout(run, 0);
    });
  }
  return warming;
}

function excerpt(text: string, query: string, radius = 60) {
  const idx = text.toLowerCase().indexOf(query);
  if (idx === -1) return text.length > 140 ? `${text.slice(0, 140).trim()}…` : text;
  const start = Math.max(0, idx - radius);
  const end = Math.min(text.length, idx + query.length + radius);
  return `${start > 0 ? "…" : ""}${text.slice(start, end).trim()}${end < text.length ? "…" : ""}`;
}

function chapterPreview(group: ScriptureVerse[]) {
  const text = group[0].text;
  return text.length > 140 ? `${text.slice(0, 140).trim()}…` : text;
}

export function getChapter(book: string, chapter: number) {
  const { paragraphs: allParagraphs } = load();
  return allParagraphs.get(`${book} ${chapter}`) || [];
}

export function getChapterCount(book: string) {
  // O(1): the max chapter per book is indexed during load().
  return load().chapterCounts.get(book) || 0;
}

function findBook(query: string) {
  const { books: allBooks } = load();
  const exact = allBooks.find((b) => b.toLowerCase() === query);
  if (exact) return exact;
  return allBooks.find((b) => b.toLowerCase().startsWith(query));
}

function searchBook(book: string, limit: number): ScriptureMatch[] {
  const chapterCount = getChapterCount(book);
  const popular = POPULAR_SCRIPTURES[book] || [];
  const ordered = [...popular, ...Array.from({ length: chapterCount }, (_, i) => i + 1)];
  const results: ScriptureMatch[] = [];
  const seen = new Set<number>();
  for (const chapter of ordered) {
    if (results.length >= limit || seen.has(chapter)) continue;
    seen.add(chapter);
    const group = getChapter(book, chapter);
    if (!group.length) continue;
    results.push({
      id: `${book}-${chapter}`,
      reference: `${book} ${chapter}`,
      book,
      chapter,
      verse: null,
      snippet: chapterPreview(group),
    });
  }
  return results;
}

// Matches "psalm", "psalm 4", "psalm4", "psalm 4:", "psalm 4:1", "1 corinthians 13:4" —
// the space between the book name and the chapter number is optional, so "psalm4" and
// "psalm 4" resolve identically.
const MENTION_PATTERN = /^([1-3]?\s?[a-zA-Z]+)\s*(\d+)?\s*(:\s*(\d*))?$/;

export type MentionResolution = {
  matches: ScriptureMatch[];
  invalidVerse: boolean;
};

export function resolveMention(rawQuery: string): MentionResolution {
  const trimmed = rawQuery.trim();
  if (trimmed.length < 2) return { matches: [], invalidVerse: false };

  const parsed = MENTION_PATTERN.exec(trimmed);
  if (!parsed) return { matches: [], invalidVerse: false };
  const [, bookPart, chapterPart, colonPart, versePart] = parsed;

  const book = findBook(bookPart.trim().toLowerCase());
  if (!book) return { matches: [], invalidVerse: false };

  // Just the title ("@psalm") — the user only wants the book, so surface its popular chapters.
  if (!chapterPart) return { matches: searchBook(book, 5), invalidVerse: false };

  const chapter = Number(chapterPart);
  const chapterVerses = getChapter(book, chapter);
  if (!chapterVerses.length) return { matches: [], invalidVerse: false };

  // Book + chapter, no colon yet ("@psalm 4") — suggest that single chapter.
  if (!colonPart) {
    return {
      matches: [
        {
          id: `${book}-${chapter}`,
          reference: `${book} ${chapter}`,
          book,
          chapter,
          verse: null,
          snippet: chapterPreview(chapterVerses),
        },
      ],
      invalidVerse: false,
    };
  }

  // Colon typed but no verse yet ("@psalm 4:") — offer the chapter's verses to pick from.
  if (!versePart) {
    return {
      matches: chapterVerses.slice(0, 8).map((v) => ({
        id: `${book}-${chapter}-${v.verse}`,
        reference: `${book} ${chapter}:${v.verse}`,
        book,
        chapter,
        verse: v.verse,
        snippet: v.text,
      })),
      invalidVerse: false,
    };
  }

  // Verse typed ("@psalm 4:1") — it either exists or it doesn't.
  const verseNumber = Number(versePart);
  const verse = chapterVerses.find((v) => v.verse === verseNumber);
  if (!verse) return { matches: [], invalidVerse: true };
  return {
    matches: [
      {
        id: `${book}-${chapter}-${verseNumber}`,
        reference: `${book} ${chapter}:${verseNumber}`,
        book,
        chapter,
        verse: verseNumber,
        snippet: verse.text,
      },
    ],
    invalidVerse: false,
  };
}

export function searchScripture(query: string, limit = 12): ScriptureMatch[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  const book = findBook(q);
  if (book) return searchBook(book, limit);

  const { verses: allVerses, paragraphs: allParagraphs } = load();
  const results: ScriptureMatch[] = [];
  const seen = new Set<string>();

  const add = (v: ScriptureVerse, snippet: string) => {
    const id = `${v.book}-${v.chapter}-${v.verse}`;
    if (seen.has(id)) return;
    seen.add(id);
    results.push({
      id,
      reference: `${v.book} ${v.chapter}:${v.verse}`,
      book: v.book,
      chapter: v.chapter,
      verse: v.verse,
      snippet,
    });
  };

  for (const v of allVerses) {
    if (results.length >= limit) break;
    if (v.text.toLowerCase().includes(q)) add(v, excerpt(v.text, q));
  }

  if (results.length < limit && q.includes(" ")) {
    for (const group of allParagraphs.values()) {
      if (results.length >= limit) break;
      const joined = group.map((v) => v.text).join(" ");
      if (joined.toLowerCase().includes(q)) add(group[0], excerpt(joined, q));
    }
  }

  return results.slice(0, limit);
}
