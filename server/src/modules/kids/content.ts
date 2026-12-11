/**
 * Starter kids content, the same set the app's dev mode shows. Seeded into
 * the KidsItem collection on boot when it is empty; after that the editorial
 * team manages content in the database.
 */
export const BADGES = [
  { id: "first-star", label: "First star", color: "sun", shape: "star" },
  { id: "noticer", label: "Noticer", color: "sky", shape: "eye" },
  { id: "kind-heart", label: "Kind heart", color: "pink", shape: "heart" },
  { id: "brave", label: "Brave", color: "orange", shape: "shield" },
  { id: "quiz-whiz", label: "Quiz whiz", color: "grape", shape: "spark" },
] as const;

export const STARTER = {
    infographic: {
      id: "info-ads",
      title: "What is an ad trying to make you feel?",
      subtitle: "Become an ad detective",
      color: "sky",
      stars: 3,
      steps: [
        {
          title: "Ads are everywhere",
          body: "Kids can see this many ads in just one day.",
          visual: "big-number",
          data: { value: 300, suffix: "+", caption: "ads a day, on screens, signs and packets" },
        },
        {
          title: "Where do you see them?",
          body: "Here is where ads find kids most.",
          visual: "bars",
          data: {
            items: [
              { label: "Videos", value: 90, color: "coral" },
              { label: "Games", value: 70, color: "grape" },
              { label: "TV", value: 55, color: "sky" },
              { label: "Shops", value: 35, color: "mint" },
            ],
            max: 100,
            unit: "%",
          },
        },
        {
          title: "How an ad works",
          visual: "steps",
          data: {
            items: [
              "It grabs your eyes with colour and noise",
              "It shows happy, cool people",
              "It whispers: you need this to feel like them",
              "It asks you to buy, tap or nag",
            ],
          },
        },
        {
          title: "What it says vs what is true",
          visual: "compare",
          data: {
            left: { label: "The ad says", points: ["You'll be popular", "You'll be happy", "Everyone has one"] },
            right: { label: "The truth", points: ["Friends like YOU", "Happy comes from people", "Lots of kids don't"] },
          },
        },
        {
          title: "Your detective checklist",
          body: "Tap each one next time you see an ad.",
          visual: "checklist",
          data: {
            items: ["Who made this?", "What do they want me to do?", "How is it making me feel?", "Do I really need it?"],
          },
        },
      ],
    },
    story: {
      id: "story-lunch",
      title: "Mia and the empty seat",
      value: "Kindness",
      color: "pink",
      stars: 3,
      pages: [
        { scene: "sunrise", text: "It was Mia's first day at a brand-new school." },
        { scene: "rain", text: "At lunch, every table was full of friends. Mia's tummy felt wobbly." },
        { scene: "screen", text: "Some kids were laughing at a video. Nobody looked up." },
        { scene: "friends", text: "Then Sam slid over and said, “There's room here. Want to sit with us?”" },
        { scene: "heart", text: "Mia smiled the biggest smile. One small kind thing made the whole day bright." },
      ],
      wonder: "Who could you save a seat for this week?",
    },
    quiz: {
      id: "quiz-screens",
      title: "Screens and your brain",
      color: "mint",
      starsPerQuestion: 2,
      questions: [
        {
          prompt: "Why do videos play the next one by themselves?",
          answers: ["To keep you watching longer", "Because they love you", "It's an accident"],
          correct: 0,
          why: "Apps are built to keep you watching. You get to decide when to stop!",
        },
        {
          prompt: "You feel grumpy after lots of screen time. What helps?",
          answers: ["One more game", "Go play or talk to someone", "Watch it louder"],
          correct: 1,
          why: "Moving and talking to people help your brain feel good again.",
        },
        {
          prompt: "A cartoon makes a mean joke look funny. What can you ask?",
          answers: ["Is it kind?", "How do I copy it?", "Nothing"],
          correct: 0,
          why: "Shows can make unkind things look cool. Asking “is it kind?” is a superpower.",
        },
        {
          prompt: "Someone online you don't know asks for your photo. You…",
          answers: ["Send it fast", "Tell a grown-up you trust", "Keep it a secret"],
          correct: 1,
          why: "Always tell a grown-up. You never get in trouble for telling.",
        },
      ],
    },
};
