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

function load() {
  if (verses && paragraphs && books) return { verses, paragraphs, books };
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- deferred so the 7MB dataset only parses on first search.
  const raw: RawVerse[] = require("@/assets/bible/kjv.json");
  verses = raw.map((v) => ({
    book: v.book,
    chapter: Number(v.chapter),
    verse: Number(v.verse),
    text: v.text.trim(),
  }));
  paragraphs = new Map();
  books = [];
  const seenBooks = new Set<string>();
  for (const v of verses) {
    const key = `${v.book} ${v.chapter}`;
    const group = paragraphs.get(key);
    if (group) group.push(v);
    else paragraphs.set(key, [v]);
    if (!seenBooks.has(v.book)) {
      seenBooks.add(v.book);
      books.push(v.book);
    }
  }
  return { verses, paragraphs, books };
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
  const { verses: allVerses } = load();
  let max = 0;
  for (const v of allVerses) if (v.book === book && v.chapter > max) max = v.chapter;
  return max;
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
