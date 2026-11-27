/**
 * Relationship Growth content (Module 06). Ten topics, each with interactive exercises.
 * Content is educational, not therapy; every topic links to the safety resources screen.
 * Draft copy written for this build: it needs review by the content and clinical advisers
 * listed in OPEN_QUESTIONS.md before release.
 *
 * Exercise kinds:
 * - scenario: pick a response to a situation; each option explains why it helps or not.
 * - steps: a guided practice the couple does together, checked off step by step.
 * - reflect: private prompts answered in text; answers stay on this device (TD-09).
 * - builder: fill structured parts (for example the four parts of a nonviolent request) and
 *   see them assembled into one sentence.
 */

export type ExerciseKind = 'scenario' | 'steps' | 'reflect' | 'builder';

export interface ScenarioOption {
  text: string;
  helpful: boolean;
  why: string;
}

export interface Exercise {
  id: string;
  kind: ExerciseKind;
  title: string;
  minutes: number;
  intro: string;
  /** scenario */
  situation?: string;
  options?: ScenarioOption[];
  /** steps and reflect */
  items?: string[];
  /** builder */
  parts?: { key: string; label: string; placeholder: string; join: string }[];
  together?: boolean;
}

export interface Topic {
  id: string;
  title: string;
  summary: string;
  icon: string;
  keyIdeas: string[];
  exercises: Exercise[];
}

export const TOPICS: Topic[] = [
  {
    id: 'emotional-intelligence',
    title: 'Emotional intelligence',
    summary: 'Notice, name and handle feelings, yours and theirs.',
    icon: 'sparkles-outline',
    keyIdeas: [
      'Naming a feeling precisely ("disappointed" rather than "bad") makes it easier to handle.',
      'Feelings carry information about needs. They are not instructions.',
      'You can acknowledge a feeling without agreeing with the conclusion attached to it.',
    ],
    exercises: [
      {
        id: 'ei-name-it',
        kind: 'reflect',
        title: 'Name it to tame it',
        minutes: 4,
        intro: 'Think of a moment today when you felt something strongly.',
        items: ['What happened, in one sentence?', 'Which word fits the feeling best? Try to be specific.', 'What did that feeling want you to do?', 'What did you actually need in that moment?'],
      },
      {
        id: 'ei-scenario',
        kind: 'scenario',
        title: 'The quiet evening',
        minutes: 2,
        intro: 'Choose the response you think helps most.',
        situation: 'Your partner comes home, says "fine" when you ask about their day, and goes quiet.',
        options: [
          { text: '"You always shut me out."', helpful: false, why: 'A generalisation puts them on the defensive and closes the door.' },
          { text: '"You seem tired. Want some space, or would talking help?"', helpful: true, why: 'It names what you notice and offers a choice without pressure.' },
          { text: 'Say nothing and stay out of the way all evening.', helpful: false, why: 'Space can help, but without checking in it can feel like distance.' },
        ],
      },
    ],
  },
  {
    id: 'active-listening',
    title: 'Active listening',
    summary: 'Listen to understand, not to reply.',
    icon: 'ear-outline',
    keyIdeas: ['Reflect back what you heard before you respond.', 'Ask one open question rather than offering a fix.', 'Check: "Did I get that right?"'],
    exercises: [
      {
        id: 'al-mirror',
        kind: 'steps',
        title: 'Mirror, validate, empathise',
        minutes: 10,
        together: true,
        intro: 'One of you speaks for two minutes about something on your mind. The other listens, then you swap.',
        items: [
          'Speaker: share something that matters to you this week.',
          'Listener: mirror it back. "What I heard is…"',
          'Listener: ask "Is there more?" and let them add to it.',
          'Listener: validate. "That makes sense, because…"',
          'Listener: empathise. "I imagine you feel…"',
          'Swap roles and repeat.',
        ],
      },
      {
        id: 'al-scenario',
        kind: 'scenario',
        title: 'Fix or listen?',
        minutes: 2,
        intro: 'Choose the response that shows you are listening.',
        situation: '"My manager criticised my report in front of everyone."',
        options: [
          { text: '"You should email HR about it."', helpful: false, why: 'Jumping to a fix can feel like you skipped over how it felt.' },
          { text: '"That sounds embarrassing. What was that like?"', helpful: true, why: 'It reflects the feeling and invites them to say more.' },
          { text: '"My boss does that too, last week…"', helpful: false, why: 'Shifting to your story moves the focus away from them.' },
        ],
      },
    ],
  },
  {
    id: 'attachment',
    title: 'Attachment patterns',
    summary: 'Understand how you each seek closeness and reassurance.',
    icon: 'link-outline',
    keyIdeas: [
      'Attachment patterns describe tendencies, not fixed labels.',
      'Under stress some people move toward connection and others need distance first.',
      'Naming your pattern to each other makes it easier to meet halfway.',
    ],
    exercises: [
      {
        id: 'at-reflect',
        kind: 'reflect',
        title: 'When I feel distant',
        minutes: 5,
        intro: 'These questions are for you. Your answers stay on this phone.',
        items: ['When I feel disconnected from my partner, my first urge is to…', 'What helps me feel safe again is…', 'Something my partner does that reassures me is…', 'One thing I could ask for more clearly is…'],
      },
      {
        id: 'at-scenario',
        kind: 'scenario',
        title: 'The late reply',
        minutes: 2,
        intro: 'Choose the most balanced reaction.',
        situation: 'Your partner hasn\'t replied to your message for several hours.',
        options: [
          { text: 'Send several more messages asking if they\'re upset.', helpful: false, why: 'Anxiety pushes for instant reassurance, which can feel like pressure.' },
          { text: 'Notice the worry, remind yourself they\'re likely busy, and check in later.', helpful: true, why: 'It acknowledges your feeling while giving the relationship the benefit of the doubt.' },
          { text: 'Decide to ignore them when they do reply.', helpful: false, why: 'Withdrawing to protect yourself often creates the distance you fear.' },
        ],
      },
    ],
  },
  {
    id: 'nonviolent-communication',
    title: 'Nonviolent communication',
    summary: 'Turn complaints into clear, kind requests.',
    icon: 'chatbubbles-outline',
    keyIdeas: ['Observation without judgement.', 'Feeling, in your own words.', 'The need behind the feeling.', 'A specific, doable request.'],
    exercises: [
      {
        id: 'nvc-builder',
        kind: 'builder',
        title: 'Build a request',
        minutes: 5,
        intro: 'Think of something that bothered you. Fill in the four parts and see the sentence come together.',
        parts: [
          { key: 'observation', label: 'What I observed', placeholder: 'the dishes were left in the sink last night', join: 'When ' },
          { key: 'feeling', label: 'How I felt', placeholder: 'frustrated', join: ', I felt ' },
          { key: 'need', label: 'What I need', placeholder: 'to share the work at home', join: ', because I need ' },
          { key: 'request', label: 'What I am asking', placeholder: 'do them before bed when it is your turn', join: '. Would you be willing to ' },
        ],
      },
      {
        id: 'nvc-scenario',
        kind: 'scenario',
        title: 'Spot the observation',
        minutes: 2,
        intro: 'Which statement is an observation without judgement?',
        situation: 'Your partner was on their phone during dinner.',
        options: [
          { text: '"You never pay attention to me."', helpful: false, why: '"Never" is an evaluation, not something you observed.' },
          { text: '"You were on your phone for most of dinner."', helpful: true, why: 'It describes what happened without blame.' },
          { text: '"You\'re addicted to your phone."', helpful: false, why: 'A label invites an argument about the label.' },
        ],
      },
    ],
  },
  {
    id: 'conflict-resolution',
    title: 'Conflict resolution',
    summary: 'Disagree without damage, and repair afterwards.',
    icon: 'git-merge-outline',
    keyIdeas: ['Start gently: a soft start-up predicts a better outcome.', 'Take a break of at least 20 minutes when you feel flooded.', 'Repair attempts matter more than winning.'],
    exercises: [
      {
        id: 'cr-timeout',
        kind: 'steps',
        title: 'Agree a time-out plan',
        minutes: 8,
        together: true,
        intro: 'Agree this together while you are calm, so it works when you are not.',
        items: [
          'Choose a word or gesture either of you can use to pause.',
          'Agree how long a break lasts (20 to 60 minutes).',
          'Agree what each of you does during the break (no rehearsing the argument).',
          'Agree who restarts the conversation and how.',
          'Write the plan somewhere you both can see it.',
        ],
      },
      {
        id: 'cr-repair',
        kind: 'scenario',
        title: 'Making a repair',
        minutes: 2,
        intro: 'Which repair attempt is most likely to land?',
        situation: 'An argument about money got heated and you raised your voice.',
        options: [
          { text: '"Sorry, but you started it."', helpful: false, why: 'An apology with "but" cancels itself.' },
          { text: '"I raised my voice and I\'m sorry. Can we try again more slowly?"', helpful: true, why: 'It owns your part and offers a way back in.' },
          { text: 'Wait until it blows over and don\'t mention it.', helpful: false, why: 'Unrepaired moments tend to build up.' },
        ],
      },
    ],
  },
  {
    id: 'empathy',
    title: 'Empathy',
    summary: 'Step into your partner\'s view before stating your own.',
    icon: 'heart-half-outline',
    keyIdeas: ['Empathy is understanding, not agreement.', 'Curiosity beats assumption.', 'Say what you imagine and let them correct you.'],
    exercises: [
      {
        id: 'em-swap',
        kind: 'steps',
        title: 'Perspective swap',
        minutes: 10,
        together: true,
        intro: 'Pick a small, recent disagreement. Each of you tells it from the other\'s side.',
        items: ['Partner A tells the story as Partner B experienced it.', 'Partner B says what A got right and adds what was missed.', 'Swap.', 'Each of you names one thing you understand better now.'],
      },
      {
        id: 'em-reflect',
        kind: 'reflect',
        title: 'Their week',
        minutes: 4,
        intro: 'Private reflection. Your answers stay on this phone.',
        items: ['What has been hardest for my partner this week?', 'What might they need from me that they haven\'t asked for?', 'One small thing I can do tomorrow:'],
      },
    ],
  },
  {
    id: 'boundaries',
    title: 'Healthy boundaries',
    summary: 'Say what is okay and not okay for you, kindly and clearly.',
    icon: 'shield-checkmark-outline',
    keyIdeas: ['A boundary describes what you will do, not what the other person must do.', 'Boundaries protect the relationship as well as you.', 'Respecting a "no" builds trust.'],
    exercises: [
      {
        id: 'bd-builder',
        kind: 'builder',
        title: 'Phrase a boundary',
        minutes: 4,
        intro: 'Fill in the parts to phrase a boundary as something you will do.',
        parts: [
          { key: 'situation', label: 'The situation', placeholder: 'we talk about work after 10pm', join: 'When ' },
          { key: 'impact', label: 'What it does to me', placeholder: 'I can\'t switch off and sleep badly', join: ', ' },
          { key: 'action', label: 'What I will do', placeholder: 'suggest we pick it up the next morning', join: '. So I\'m going to ' },
        ],
      },
      {
        id: 'bd-scenario',
        kind: 'scenario',
        title: 'Hearing a no',
        minutes: 2,
        intro: 'Choose the response that respects the boundary.',
        situation: 'You suggest a weekend with friends and your partner says they need a quiet weekend at home.',
        options: [
          { text: '"Fine, I\'ll go alone then."', helpful: false, why: 'The tone turns their need into a punishment.' },
          { text: '"Okay. Would you mind if I go for one evening, and we keep the rest quiet?"', helpful: true, why: 'It respects their need and looks for a version that works for both.' },
          { text: 'Keep asking until they agree.', helpful: false, why: 'Pressure after a "no" erodes trust.' },
        ],
      },
    ],
  },
  {
    id: 'trust',
    title: 'Trust',
    summary: 'Build trust through small, reliable moments.',
    icon: 'lock-closed-outline',
    keyIdeas: ['Trust grows from many small kept promises.', 'Turning toward bids for attention builds it; ignoring them erodes it.', 'Transparency is offered, not demanded.'],
    exercises: [
      {
        id: 'tr-bids',
        kind: 'steps',
        title: 'Notice the bids',
        minutes: 5,
        intro: 'For one day, notice small bids for connection: a comment, a look, a joke.',
        items: ['Notice three bids your partner makes today.', 'Turn toward each one, even briefly.', 'Make one clear bid of your own.', 'Tonight, tell each other one bid you noticed.'],
      },
      {
        id: 'tr-reflect',
        kind: 'reflect',
        title: 'Promises',
        minutes: 3,
        intro: 'Private reflection. Your answers stay on this phone.',
        items: ['A small promise I kept this week:', 'A small promise I could keep better:', 'Something that helps me trust my partner:'],
      },
    ],
  },
  {
    id: 'appreciation',
    title: 'Appreciation',
    summary: 'Notice the good and say it out loud.',
    icon: 'sunny-outline',
    keyIdeas: ['Specific thanks land better than general praise.', 'Appreciate who they are, not only what they do.', 'Saying it today matters more than saying it perfectly.'],
    exercises: [
      {
        id: 'ap-three',
        kind: 'reflect',
        title: 'Three good things',
        minutes: 3,
        intro: 'Write three specific things you appreciated about your partner recently. Share one of them today.',
        items: ['First:', 'Second:', 'Third:'],
      },
      {
        id: 'ap-builder',
        kind: 'builder',
        title: 'Say thank you well',
        minutes: 2,
        intro: 'Make a thank-you specific.',
        parts: [
          { key: 'what', label: 'What they did', placeholder: 'made coffee before my early meeting', join: 'Thank you for ' },
          { key: 'effect', label: 'What it meant', placeholder: 'I felt looked after', join: '. It meant ' },
        ],
      },
    ],
  },
  {
    id: 'emotional-intimacy',
    title: 'Emotional intimacy',
    summary: 'Feel known, and let your partner know you.',
    icon: 'flame-outline',
    keyIdeas: ['Intimacy grows through gradual, mutual openness.', 'Questions about dreams and fears deepen connection.', 'Responding with care matters more than having the right words.'],
    exercises: [
      {
        id: 'in-questions',
        kind: 'steps',
        title: 'Twenty minutes, four questions',
        minutes: 20,
        together: true,
        intro: 'Take turns answering. Listen without interrupting.',
        items: [
          'What made you smile this week?',
          'What is something you are looking forward to?',
          'What is something you have been worried about lately?',
          'What is one thing I could do that would make you feel loved this week?',
        ],
      },
      {
        id: 'in-scenario',
        kind: 'scenario',
        title: 'When they open up',
        minutes: 2,
        intro: 'Choose the response that keeps the door open.',
        situation: 'Your partner shares that they sometimes feel they are not good enough at their job.',
        options: [
          { text: '"Don\'t be silly, you\'re great."', helpful: false, why: 'Kindly meant, but it can dismiss the feeling.' },
          { text: '"Thank you for telling me. What makes you feel that way?"', helpful: true, why: 'It honours the openness and invites more.' },
          { text: '"Everyone feels that sometimes."', helpful: false, why: 'Normalising too quickly can feel like the conversation is over.' },
        ],
      },
    ],
  },
];

export function findTopic(id: string) {
  return TOPICS.find((t) => t.id === id);
}

export function findExercise(id: string): { topic: Topic; exercise: Exercise } | undefined {
  for (const topic of TOPICS) {
    const exercise = topic.exercises.find((e) => e.id === id);
    if (exercise) return { topic, exercise };
  }
  return undefined;
}

/** Daily practice pool for Home: deterministic per day so it doesn't change on every render. */
export const DAILY_PROMPTS: { id: string; title: string; body: string; exerciseId?: string }[] = [
  { id: 'dp-1', title: 'Share one appreciation', body: 'Tell your partner one specific thing you appreciated this week.', exerciseId: 'ap-builder' },
  { id: 'dp-2', title: 'Ask an open question', body: '"What was the best part of your day?" Then just listen.', exerciseId: 'al-scenario' },
  { id: 'dp-3', title: 'Notice a bid', body: 'Turn toward one small bid for connection today.', exerciseId: 'tr-bids' },
  { id: 'dp-4', title: 'Name a feeling', body: 'Find the precise word for something you felt today.', exerciseId: 'ei-name-it' },
  { id: 'dp-5', title: 'Plan a small moment', body: 'Ten minutes together, phones away, tonight.' },
  { id: 'dp-6', title: 'Make one request', body: 'Turn a small complaint into a clear, kind request.', exerciseId: 'nvc-builder' },
  { id: 'dp-7', title: 'Four questions', body: 'Try the twenty-minute conversation together.', exerciseId: 'in-questions' },
];

export function dailyPrompt(dayNumber: number) {
  return DAILY_PROMPTS[((dayNumber % DAILY_PROMPTS.length) + DAILY_PROMPTS.length) % DAILY_PROMPTS.length]!;
}
