/** The twenty topics of Forooms. Posts are tagged with these names. */
export const TOPICS = [
  "Religion & Spirituality",
  "Politics & Governance",
  "Relationships & Love",
  "Family & Parenting",
  "Education & Learning",
  "Money & Finance",
  "Culture & Traditions",
  "Health & Well-being",
  "Technology & Innovation",
  "Human Behaviour",
  "Society & Social Issues",
  "Law, Justice & Rights",
  "Business & Entrepreneurship",
  "Personal Development",
  "Environment & Nature",
  "Sports & Recreation",
  "Entertainment & Media",
  "Philosophy & Morality",
  "Work & Career",
  "History & World Affairs",
];

export type Topic = (typeof TOPICS)[number];

/** A URL-safe id for a topic: "Money & Finance" → "money-finance". */
export function topicSlug(name: string) {
  return name
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** The topic for a slug, or for a name typed any which way. */
export function topicFromSlug(slug: string | undefined): Topic | undefined {
  if (!slug) return undefined;
  const key = topicSlug(slug);
  return TOPICS.find((t) => topicSlug(t) === key);
}

/** One line on what each topic covers, shown on its page. */
export const TOPIC_BLURBS: Record<Topic, string> = {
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
