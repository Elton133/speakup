import { TOPICS } from "./topics";

/**
 * Topics for Explore and the topic pages, as in the app
 * (mobile/src/data/topics.ts, topic-images.ts).
 */

/** A URL-safe id for a topic: "Money & Finance" → "money-finance". */
export function topicSlug(name: string) {
  return name
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** decodeURIComponent that never throws on a stray "%". */
export function safeDecode(v: string) {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

/** The topic for a slug, or for a name typed any which way. */
export function topicFromSlug(slug: string | undefined): string | undefined {
  if (!slug) return undefined;
  const key = topicSlug(safeDecode(slug));
  return TOPICS.find((t) => topicSlug(t) === key);
}

export const TOPIC_BLURBS: Record<string, string> = {
  "Religion & Spirituality": "Belief, doubt, practice and what gives life meaning.",
  "Politics & Governance": "How we are governed, who decides and what should change.",
  "Relationships & Love": "Dating, marriage, friendship and the hard conversations in between.",
  "Family & Parenting": "Raising children, caring for parents and everything family asks of us.",
  "Education & Learning": "School, self-teaching and how people actually learn.",
  "Money & Finance": "Earning, saving, spending and talking honestly about money.",
  "Culture & Traditions": "Where we come from and which customs we keep.",
  "Health & Well-being": "Body, mind and the habits that keep us going.",
  "Technology & Innovation": "New tools, what they change and what they cost us.",
  "Human Behaviour": "Why people do what they do.",
  "Society & Social Issues": "The problems we share and how to face them.",
  "Law, Justice & Rights": "Fairness, rights and how the law works in real life.",
  "Business & Entrepreneurship": "Starting, running and growing something of your own.",
  "Personal Development": "Becoming who you want to be, one habit at a time.",
  "Environment & Nature": "The planet, the weather and how we live on it.",
  "Sports & Recreation": "Games, fitness and the teams we argue about.",
  "Entertainment & Media": "Music, film, shows and what everyone is talking about.",
  "Philosophy & Morality": "Right, wrong and the big questions.",
  "Work & Career": "Jobs, bosses, pay and finding work that fits.",
  "History & World Affairs": "What happened, what is happening and why it matters.",
};

const unsplash = (id: string) => `https://images.unsplash.com/photo-${id}?w=600&h=240&fit=crop&auto=format&q=70`;

const BY_TOPIC: Record<string, string> = {
  "religion & spirituality": unsplash("1507692049790-de58290a4334"),
  "family & parenting": unsplash("1476234251651-f353703a034d"),
  "culture & traditions": unsplash("1501386761578-eac5c94b800a"),
  "personal development": unsplash("1500530855697-b586d89ba3ee"),
};

const POOL = [
  unsplash("1511632765486-a01980e01a18"),
  unsplash("1529156069898-49953e39b3ac"),
  unsplash("1519681393784-d120267933ba"),
  unsplash("1469474968028-56623f02e42e"),
  unsplash("1529070538774-1843cb3265df"),
  unsplash("1517486808906-6ca8b3f04846"),
  unsplash("1523240795612-9a054b0db644"),
];

/** A cover photo per topic (Unsplash License), stable by name. */
export function topicImage(topic: string) {
  const key = topic.trim().toLowerCase();
  if (BY_TOPIC[key]) return BY_TOPIC[key];
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
  return POOL[Math.abs(hash) % POOL.length];
}
