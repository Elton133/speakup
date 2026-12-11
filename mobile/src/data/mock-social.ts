export type MockPerson = {
  id: string;
  name: string;
  handle: string;
  initials: string;
  color: string;
  bio: string;
  following?: boolean;
};

export type MockPost = {
  id: string;
  author: MockPerson;
  time: string;
  body: string;
  topic: string;
  likes: number;
  replies: number;
  reposts: number;
  liked?: boolean;
  scripture?: string;
  kind?: "thought" | "question" | "prayer" | "testimony";
  mediaKind?: "photo" | "video" | "voice" | "poll" | "link";
  mediaColor?: string;
  mediaTitle?: string;
  poll?: { option: string; votes: number }[];
  hot?: boolean;
  views?: number;
  /** Short pull-quote for the hero cards; `body` is too long to set at display size. */
  headline?: string;
};

export const me: MockPerson = {
  id: "me",
  name: "Elton John",
  handle: "eltonspeaks",
  initials: "EJ",
  color: "#BCE7E1",
  bio: "Learning to live what I believe. Building spaces for honest faith.",
};

export const people: MockPerson[] = [
  {
    id: "ama",
    name: "Ama Owusu",
    handle: "amaowusu",
    initials: "AO",
    color: "#E7DDFC",
    bio: "Faith, culture and the brave questions between them.",
    following: true,
  },
  {
    id: "joel",
    name: "Joel Mensah",
    handle: "joelthinks",
    initials: "JM",
    color: "#F7DDD0",
    bio: "Trying to make conviction useful beyond Sunday.",
  },
  {
    id: "naomi",
    name: "Naomi Boateng",
    handle: "naomib",
    initials: "NB",
    color: "#F6E7A7",
    bio: "Stories, Scripture and community work in Accra.",
  },
  {
    id: "kwame",
    name: "Kwame Asare",
    handle: "kasare",
    initials: "KA",
    color: "#CFE8F8",
    bio: "Asking better questions. Listening before answering.",
  },
];

export const posts: MockPost[] = [
  {
    id: "honesty",
    author: people[0],
    time: "8m",
    topic: "Honest faith",
    kind: "question",
    body: "What if doubt is not the opposite of faith, but the place where borrowed beliefs finally become your own? Should the church make more room for honest questions?",
    likes: 184,
    replies: 32,
    reposts: 21,
    liked: true,
    mediaKind: "poll",
    poll: [
      { option: "Yes, questions belong", votes: 78 },
      { option: "Not in every setting", votes: 22 },
    ],
    hot: true,
    views: 4280,
    headline: "Should the church make more room for honest questions?",
  },
  {
    id: "street-light",
    author: people[1],
    time: "24m",
    topic: "Beyond the walls",
    kind: "testimony",
    body: "Our church packed 80 meals this morning. No stage, no spotlight—just neighbours learning each other’s names and faith becoming practical.",
    likes: 326,
    replies: 41,
    reposts: 67,
    mediaKind: "photo",
    mediaColor: "#BCE7E1",
    mediaTitle: "Faith made visible · Accra outreach",
    scripture: "Let us not love with words or speech but with actions and in truth. — 1 John 3:18",
    views: 8420,
  },
  {
    id: "prayer",
    author: people[2],
    time: "1h",
    topic: "Prayer",
    kind: "prayer",
    body: "Starting a difficult conversation with my family tonight. I don’t need perfect words—just courage, gentleness and people willing to pray with me.",
    likes: 92,
    replies: 19,
    reposts: 4,
    mediaKind: "voice",
    mediaTitle: "0:42 voice thought",
    views: 1900,
  },
];

export const circles = [
  {
    id: "questions",
    name: "The Question Room",
    detail: "Honest doubts. Patient answers. No pretending.",
    members: 8420,
    color: "#111117",
    accent: "#BCE7E1",
  },
  {
    id: "culture",
    name: "Faith × Culture",
    detail: "Where belief meets work, art and everyday life.",
    members: 5160,
    color: "#E7DDFC",
    accent: "#111117",
  },
  {
    id: "serve",
    name: "Beyond the Walls",
    detail: "Turn conviction into practical service.",
    members: 3910,
    color: "#F7DDD0",
    accent: "#111117",
  },
];

export const topics = [
  { id: "scripture", name: "Scripture", followers: "42K", postsToday: "3.8K", color: "#BCE7E1" },
  { id: "prayer", name: "Prayer", followers: "61K", postsToday: "5.1K", color: "#E7DDFC" },
  { id: "purpose", name: "Purpose", followers: "34K", postsToday: "2.4K", color: "#F6E7A7" },
  {
    id: "faith-culture",
    name: "Faith × Culture",
    followers: "29K",
    postsToday: "2.2K",
    color: "#F7DDD0",
  },
] as const;

export const notifications = [
  {
    id: "n1",
    when: "Today",
    person: people[0],
    text: "responded to your thought about purpose.",
    action: "View",
  },
  { id: "n2", when: "Today", person: people[2], text: "started following you.", action: "Follow" },
  {
    id: "n3",
    when: "Today",
    person: people[1],
    text: "carried your thought into their Circle.",
    action: "View",
  },
  {
    id: "n4",
    when: "This week",
    person: people[3],
    text: "mentioned you in Honest Faith.",
    action: "View",
  },
];

/**
 * The post both hero cards promote. Exported by name so Home and Explore
 * cannot drift onto different copy or different counts for the same post —
 * they previously showed two headlines and two vote totals for `posts[0]`.
 */
export const featuredPost = posts[0];

/** `4280` -> `"4.2K"`. Counts on the hero cards come from the post, not prose. */
export function formatCount(value: number): string {
  if (value < 1000) return String(value);
  return `${(Math.floor(value / 100) / 10).toFixed(1).replace(/\.0$/, "")}K`;
}
