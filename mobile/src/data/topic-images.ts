/**
 * Cover photos for the topic cards on Search, from Unsplash (free to use under
 * the Unsplash License). Served from Unsplash's image CDN, sized for a card.
 */
const unsplash = (id: string) =>
  `https://images.unsplash.com/photo-${id}?w=600&h=240&fit=crop&auto=format&q=70`;

const BY_TOPIC: Record<string, string> = {
  "honest faith": unsplash("1490730141103-6cac27aaab94"),
  scripture: unsplash("1504052434569-70ad5836ab65"),
  prayer: unsplash("1438232992991-995b7058bbb3"),
  family: unsplash("1476234251651-f353703a034d"),
  culture: unsplash("1501386761578-eac5c94b800a"),
  "beyond the walls": unsplash("1544027993-37dbfe43562a"),
  testimony: unsplash("1491438590914-bc09fcaaf77a"),
  purpose: unsplash("1500530855697-b586d89ba3ee"),
  worship: unsplash("1507692049790-de58290a4334"),
  youth: unsplash("1484712401471-05c7215830eb"),
  faith: unsplash("1490730141103-6cac27aaab94"),
  // Forooms topics that have a fitting photo above.
  "religion & spirituality": unsplash("1507692049790-de58290a4334"),
  "family & parenting": unsplash("1476234251651-f353703a034d"),
  "culture & traditions": unsplash("1501386761578-eac5c94b800a"),
  "personal development": unsplash("1500530855697-b586d89ba3ee"),
};

/** For topics without a chosen photo, picked by name so each keeps its photo. */
const POOL = [
  unsplash("1511632765486-a01980e01a18"),
  unsplash("1529156069898-49953e39b3ac"),
  unsplash("1519681393784-d120267933ba"),
  unsplash("1469474968028-56623f02e42e"),
  unsplash("1529070538774-1843cb3265df"),
  unsplash("1517486808906-6ca8b3f04846"),
  unsplash("1523240795612-9a054b0db644"),
];

export function topicImage(topic: string) {
  const key = topic.trim().toLowerCase();
  if (BY_TOPIC[key]) return BY_TOPIC[key];
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
  return POOL[Math.abs(hash) % POOL.length];
}
