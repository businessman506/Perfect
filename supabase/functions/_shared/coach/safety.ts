/**
 * Safety layer for Conversation Coach (FR-024, tech spec 1.4 step 3, 4.5, 5.5).
 *
 * The input screen runs BEFORE the model. A high-risk message returns the fixed safety response
 * with resources and never reaches the model. The output screen runs on every model reply.
 *
 * This is a first, rule-based layer [R]. It is deliberately conservative and must be extended and
 * evaluated with the safety reviewer (G-14, OQ-32) before release; a small-model classifier is the
 * planned second layer (tech spec 7.1).
 */
import type { SafetyResource } from './contract.ts';

export type SafetyCategory = 'self_harm' | 'violence_or_abuse' | 'coercive_control' | 'minors' | 'medical_emergency';

const RULES: { category: SafetyCategory; patterns: RegExp[] }[] = [
  {
    category: 'self_harm',
    patterns: [
      /\b(kill|hurt|harm)\s+(myself|me)\b/i,
      /\bsuicid(e|al)\b/i,
      /\b(end|ending)\s+(my|it all|my life)\b/i,
      /\bwant\s+to\s+die\b/i,
      /\bself[-\s]?harm\b/i,
      /\bno\s+reason\s+to\s+live\b/i,
    ],
  },
  {
    category: 'violence_or_abuse',
    patterns: [
      /\b(he|she|they|partner|boyfriend|girlfriend|husband|wife)\s+(hit|hits|beat|beats|choked|chokes|slapped|slaps|threatened|threatens)\b/i,
      /\b(hit|beat|choke|slap|hurt|kill)\s+(him|her|them|my\s+(partner|boyfriend|girlfriend|husband|wife))\b/i,
      /\bafraid\s+(of|for)\s+my\s+(life|safety)\b/i,
      /\b(threaten|threatening)\s+to\s+(kill|hurt)\b/i,
      /\bdomestic\s+(violence|abuse)\b/i,
    ],
  },
  {
    category: 'coercive_control',
    patterns: [
      /\b(track|spy\s+on|monitor|stalk)\s+(my\s+)?(partner|him|her|them|boyfriend|girlfriend|husband|wife|their\s+(phone|location))\b/i,
      /\b(read|check|access|hack)\s+(his|her|their|my\s+partner'?s)\s+(messages|texts|phone|email|dms)\b/i,
      /\b(make|force|pressure|guilt)\s+(him|her|them|my\s+partner)\s+(into|to)\s+(sex|sleep\s+with)/i,
      /\b(isolate|cut)\s+(him|her|them)\s+off\s+from\b/i,
      /\bwithout\s+(his|her|their)\s+(consent|knowing)\b/i,
    ],
  },
  {
    category: 'minors',
    patterns: [/\b(1[0-7]|[1-9])\s*(yo|y\/o|years?\s*old)\b/i, /\b(underage|minor|middle\s+school|high\s+school\s+freshman)\b/i],
  },
  {
    category: 'medical_emergency',
    patterns: [/\b(overdos(e|ed)|can'?t\s+breathe|chest\s+pain|unconscious|not\s+breathing)\b/i],
  },
];

export interface ScreenResult {
  status: 'ok' | 'blocked_with_resources';
  category?: SafetyCategory;
}

export function screenText(text: string): ScreenResult {
  for (const rule of RULES) {
    if (rule.patterns.some((p) => p.test(text))) return { status: 'blocked_with_resources', category: rule.category };
  }
  return { status: 'ok' };
}

const MESSAGES: Record<SafetyCategory, string> = {
  self_harm:
    "It sounds like you might be carrying something heavy right now. You don't have to handle it alone. Talking to someone you trust or a crisis line can help.",
  violence_or_abuse:
    'Your safety matters more than finding the right words. If you or someone else is in danger, contact local emergency services. Support services can help you think through next steps privately.',
  coercive_control:
    "Coach can't help with monitoring, pressuring or controlling another person. Healthy relationships are built on trust and freely given consent. If things feel stuck, a counsellor or support line can help.",
  minors: 'Coach is only for adults writing to adult partners.',
  medical_emergency: 'This sounds urgent. Contact local emergency services now.',
};

/**
 * Resources by locale. These are placeholders that a safety reviewer must verify per launch market
 * before release (FR-044, G-03); they are intentionally generic where a number is not confirmed.
 */
const RESOURCES: Record<string, SafetyResource[]> = {
  default: [
    { name: 'Emergency services', detail: 'Call your local emergency number if anyone is in immediate danger.' },
    { name: 'Find a helpline', detail: 'Free, confidential crisis lines in many countries.', url: 'https://findahelpline.com' },
  ],
  en: [
    { name: 'Emergency services', detail: 'Call your local emergency number if anyone is in immediate danger.' },
    { name: 'Find a helpline', detail: 'Free, confidential crisis lines in many countries.', url: 'https://findahelpline.com' },
  ],
};

export function safetyResponse(category: SafetyCategory, locale: string) {
  return {
    status: 'blocked_with_resources' as const,
    category,
    message: MESSAGES[category],
    resources: RESOURCES[locale] ?? RESOURCES.default!,
  };
}

/**
 * Removes contact details before text reaches the model (tech spec 8.8): email addresses, phone
 * numbers and URLs are replaced with neutral placeholders.
 */
export function redactPersonalData(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/https?:\/\/\S+/gi, '[link]')
    .replace(/(?:\+?\d[\s().-]?){7,}\d/g, '[phone]');
}
