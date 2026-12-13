/**
 * The colour pairs behind text posts, picked from the post id so a post
 * always looks the same: in the feed, on its page and in its link preview.
 */
export const GROUNDS = [
  ["#3A1408", "#EC5800"],
  ["#0F2A3A", "#2B6CB0"],
  ["#13281F", "#0F7A6C"],
  ["#2A1033", "#7B3FA0"],
  ["#3A1418", "#B83246"],
  ["#2A2410", "#A27A12"],
] as const;
export function groundFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 33 + id.charCodeAt(i)) | 0;
  return GROUNDS[Math.abs(h) % GROUNDS.length]!;
}

