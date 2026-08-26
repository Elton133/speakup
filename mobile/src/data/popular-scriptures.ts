/**
 * Back-office ranking: which chapters surface first when someone searches a book by name
 * (e.g. typing "psalm" surfaces Psalms 23, then 91, then 46, then 51 before the rest).
 * Edit this list to change what's "popular" for a book — order is rank, first = shown first.
 */
export const POPULAR_SCRIPTURES: Record<string, number[]> = {
  Psalms: [23, 91, 46, 51, 121, 139],
  Proverbs: [3, 31],
  John: [3, 1, 15],
  Romans: [8, 12],
  Genesis: [1],
  Isaiah: [40, 53],
  Matthew: [5, 6, 28],
  Philippians: [4],
  "1 Corinthians": [13],
  Revelation: [21],
};
