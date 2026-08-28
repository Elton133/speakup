export type DailyLight = {
  id: string;
  reference: string;
  scripture: string;
  reflection: string;
  question: string;
  action: string;
};

const DAILY_LIGHTS: DailyLight[] = [
  {
    id: "light-cannot-hide",
    reference: "Matthew 5:14–16",
    scripture: "Ye are the light of the world. A city that is set on an hill cannot be hid.",
    reflection:
      "Light is useful because it is visible. What God has formed in you is not meant to remain private when it can bring clarity, courage, or hope to someone else.",
    question: "Where have you been hiding something good that should be brought into the light?",
    action: "Say one true and helpful thing today, even if it would be easier to remain quiet.",
  },
  {
    id: "walk-the-word",
    reference: "James 1:22",
    scripture: "But be ye doers of the word, and not hearers only, deceiving your own selves.",
    reflection:
      "Truth becomes visible through practice. Insight without obedience can make us feel changed while leaving our habits untouched.",
    question: "What truth do you already understand but have not yet acted upon?",
    action: "Turn one conviction into a concrete action before the day ends.",
  },
  {
    id: "guard-the-source",
    reference: "Proverbs 4:23",
    scripture: "Keep thy heart with all diligence; for out of it are the issues of life.",
    reflection:
      "What repeatedly enters your attention eventually shapes your desires, words, and decisions. Guarding your heart means choosing your influences deliberately.",
    question: "What has been shaping your inner life this week?",
    action: "Remove one noisy influence and replace it with something that strengthens truth.",
  },
  {
    id: "walk-humbly",
    reference: "Micah 6:8",
    scripture:
      "What doth the Lord require of thee, but to do justly, and to love mercy, and to walk humbly with thy God?",
    reflection:
      "A faithful life is not built only through dramatic moments. Justice, mercy, and humility give ordinary decisions eternal weight.",
    question: "Which of justice, mercy, or humility needs more room in your actions today?",
    action: "Choose one ordinary interaction and practise that quality deliberately.",
  },
  {
    id: "think-on-truth",
    reference: "Philippians 4:8",
    scripture: "Whatsoever things are true... honest... just... pure... think on these things.",
    reflection:
      "Your mind needs more than the removal of harmful thoughts; it needs worthy material. Attention is a form of cultivation.",
    question: "What thought have you been rehearsing that does not deserve your attention?",
    action: "Replace it with one true statement you can return to throughout the day.",
  },
  {
    id: "do-not-grow-weary",
    reference: "Galatians 6:9",
    scripture:
      "And let us not be weary in well doing: for in due season we shall reap, if we faint not.",
    reflection:
      "Faithfulness often feels uneventful before it becomes fruitful. A hidden season is not necessarily a wasted one.",
    question: "Where are you tempted to stop simply because the result has not appeared yet?",
    action: "Take the next faithful step without demanding immediate evidence that it worked.",
  },
  {
    id: "light-for-the-step",
    reference: "Psalm 119:105",
    scripture: "Thy word is a lamp unto my feet, and a light unto my path.",
    reflection:
      "A lamp usually reveals the next steps, not the entire road. Guidance can be sufficient without being exhaustive.",
    question: "What next step is already clear, even though the whole path is not?",
    action: "Do the clear thing first. Let tomorrow’s guidance arrive tomorrow.",
  },
];

export function getTodayKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodaysLight(date = new Date()) {
  const dayOfYear = Math.floor(
    (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
      Date.UTC(date.getFullYear(), 0, 0)) /
      86_400_000,
  );
  return DAILY_LIGHTS[dayOfYear % DAILY_LIGHTS.length];
}
