import { trusted } from "mongoose";
import { UserModel } from "../models/user.ts";

/** Names nobody may take: they'd read as the team speaking. */
export const RESERVED_HANDLES = new Set([
  "forooms", "foroomsteam", "forooms_team", "speakup", "admin", "administrator", "support", "help",
  "appreview", "team", "staff", "moderator", "mod", "official", "security", "root", "system", "null", "undefined",
]);

const VALID = /^[a-z0-9](?:[a-z0-9_]*[a-z0-9])?$/;

/** Plain lowercase letters and digits: "Kwámé  O'Neil" → ["kwame", "oneil"]. */
function words(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9]/g, ""))
    .filter(Boolean);
}

function usable(h: string) {
  return h.length >= 3 && h.length <= 24 && VALID.test(h) && !h.includes("__") && !RESERVED_HANDLES.has(h);
}

/** Is this username free to take right now? */
export async function handleAvailable(handle: string) {
  const h = handle.trim().toLowerCase();
  if (!usable(h)) return false;
  return !(await UserModel.exists({ handle: h }));
}

/**
 * Up to `count` free usernames built from a name, nicest first:
 * kwamemensah, kwame_mensah, kwamem, kwame, then with a few digits.
 */
export async function suggestHandles(name: string, count = 3) {
  const w = words(name).slice(0, 3);
  if (!w.length) return [];
  const first = w[0]!;
  const last = w.length > 1 ? w[w.length - 1]! : "";
  const base = [
    w.join(""),
    last ? `${first}_${last}` : "",
    last ? `${first}${last[0]}` : "",
    first,
    last ? `${first.charAt(0)}${last}` : "",
  ];
  const digits = Array.from({ length: 6 }, () => String(10 + Math.floor(Math.random() * 990)));
  const candidates = [...new Set([...base, ...digits.map((d, i) => `${i % 2 ? first : w.join("")}${d}`)].map((h) => h.slice(0, 24)).filter(usable))];
  const taken = new Set(
    (await UserModel.find({ handle: trusted({ $in: candidates }) }).select("handle").lean()).map((u) => u.handle),
  );
  return candidates.filter((h) => !taken.has(h)).slice(0, count);
}
