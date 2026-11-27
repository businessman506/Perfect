/**
 * Conversation Coach request and response contract (tech spec 3.3), shared by the AI gateway and
 * the app. Request bodies are validated against a CLOSED schema: unknown fields are rejected with
 * 422, so nothing unexpected, cycle data included, can ride along (tech spec 3.1, PV-03, AI-01).
 *
 * This file is plain TypeScript with no runtime dependencies so it runs in Deno and in Jest.
 */

/** The five response personalities approved by the product owner. */
export const COACH_STYLES = ['teasing', 'flirty', 'playful_challenge', 'cheeky', 'smooth'] as const;
export type CoachStyle = (typeof COACH_STYLES)[number];

export const STYLE_LABELS: Record<CoachStyle, string> = {
  teasing: 'Teasing',
  flirty: 'Flirty',
  playful_challenge: 'Playful challenge',
  cheeky: 'Cheeky',
  smooth: 'Smooth',
};

export const COACH_CONTEXTS = [
  'everyday',
  'good_morning',
  'good_night',
  'missing_you',
  'making_plans',
  'compliment',
  'reconnecting',
  'celebration',
] as const;
export type CoachContext = (typeof COACH_CONTEXTS)[number];

export const CONTEXT_LABELS: Record<CoachContext, string> = {
  everyday: 'Everyday chat',
  good_morning: 'Good morning',
  good_night: 'Good night',
  missing_you: 'Missing you',
  making_plans: 'Making plans',
  compliment: 'Giving a compliment',
  reconnecting: 'Reconnecting after a tense moment',
  celebration: 'Celebrating something',
};

/** Output languages. Interface text is English-only in v1 (open question G-12). */
export const COACH_LANGUAGES = ['en', 'es', 'fr', 'de', 'pt', 'it'] as const;
export type CoachLanguage = (typeof COACH_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<CoachLanguage, string> = {
  en: 'English',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  pt: 'Português',
  it: 'Italiano',
};

export const COACH_ACTIONS = ['generate', 'regenerate', 'shorter', 'more_natural'] as const;
export type CoachAction = (typeof COACH_ACTIONS)[number];

export const TEXT_MAX = 1000;
export const RESPONSE_MAX = 400;

export interface CoachRequest {
  /** What the person wants to reply to, or what they want to say. */
  text: string;
  context: CoachContext;
  language: CoachLanguage;
  action: CoachAction;
  /** Required for shorter and more_natural; optional for regenerate (one style instead of five). */
  style?: CoachStyle;
  /** The earlier reply being refined (shorter, more_natural). */
  previous?: string;
}

export interface CoachResponseItem {
  style: CoachStyle;
  text: string;
}

export type SafetyStatus = 'ok' | 'blocked_with_resources';

export interface SafetyResource {
  name: string;
  detail: string;
  url?: string;
}

export interface CoachResponse {
  request_id: string;
  safety: { status: SafetyStatus; category?: string; message?: string; resources: SafetyResource[] };
  responses: CoachResponseItem[];
  /** Always false in this release: Coach retention is off and no conversation table exists. */
  stored: false;
  ai_generated: true;
  truncated?: boolean;
}

export interface ValidationIssue {
  field: string;
  message: string;
}

const ALLOWED_KEYS = new Set(['text', 'context', 'language', 'action', 'style', 'previous']);

function isOneOf<T extends readonly string[]>(list: T, value: unknown): value is T[number] {
  return typeof value === 'string' && (list as readonly string[]).includes(value);
}

/** Parses an untrusted request body. Returns issues instead of throwing. */
export function parseCoachRequest(body: unknown): { ok: true; value: CoachRequest } | { ok: false; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = [];
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, issues: [{ field: '(body)', message: 'Expected a JSON object.' }] };
  }
  const obj = body as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (!ALLOWED_KEYS.has(key)) issues.push({ field: key, message: 'Unknown field.' });
  }
  const text = typeof obj.text === 'string' ? obj.text.trim() : '';
  if (!text) issues.push({ field: 'text', message: 'Write a message first.' });
  else if (text.length > TEXT_MAX) issues.push({ field: 'text', message: `Keep it under ${TEXT_MAX} characters.` });
  if (!isOneOf(COACH_CONTEXTS, obj.context)) issues.push({ field: 'context', message: 'Choose a context.' });
  if (!isOneOf(COACH_LANGUAGES, obj.language)) issues.push({ field: 'language', message: 'Choose a supported language.' });
  if (!isOneOf(COACH_ACTIONS, obj.action)) issues.push({ field: 'action', message: 'Unknown action.' });
  if (obj.style !== undefined && !isOneOf(COACH_STYLES, obj.style)) issues.push({ field: 'style', message: 'Unknown style.' });
  if ((obj.action === 'shorter' || obj.action === 'more_natural') && obj.style === undefined) {
    issues.push({ field: 'style', message: 'Choose which reply to change.' });
  }
  if (obj.previous !== undefined) {
    if (typeof obj.previous !== 'string' || obj.previous.length > RESPONSE_MAX * 2) {
      issues.push({ field: 'previous', message: 'The earlier reply is too long.' });
    }
  }
  if ((obj.action === 'shorter' || obj.action === 'more_natural') && typeof obj.previous !== 'string') {
    issues.push({ field: 'previous', message: 'Include the reply to change.' });
  }
  if (issues.length) return { ok: false, issues };
  return {
    ok: true,
    value: {
      text,
      context: obj.context as CoachContext,
      language: obj.language as CoachLanguage,
      action: obj.action as CoachAction,
      style: obj.style as CoachStyle | undefined,
      previous: typeof obj.previous === 'string' ? obj.previous : undefined,
    },
  };
}

/** Which styles a request must return. */
export function requestedStyles(req: CoachRequest): CoachStyle[] {
  return req.style ? [req.style] : [...COACH_STYLES];
}

/** JSON schema the model output must match (used for structured output and for validation). */
export function outputJsonSchema(styles: CoachStyle[]) {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['responses'],
    properties: {
      responses: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['style', 'text'],
          properties: {
            style: { type: 'string', enum: styles },
            text: { type: 'string' },
          },
        },
      },
    },
  } as const;
}

/**
 * Validates model output against the closed schema: exactly the requested styles, once each,
 * non-empty text within the length cap. Invalid output is never passed through (tech spec 3.3).
 */
export function parseModelOutput(raw: string, styles: CoachStyle[]): { ok: true; value: CoachResponseItem[] } | { ok: false; reason: string } {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'not_json' };
  }
  if (typeof data !== 'object' || data === null) return { ok: false, reason: 'not_object' };
  const responses = (data as { responses?: unknown }).responses;
  if (!Array.isArray(responses)) return { ok: false, reason: 'no_responses' };
  const seen = new Map<CoachStyle, string>();
  for (const item of responses) {
    if (typeof item !== 'object' || item === null) return { ok: false, reason: 'bad_item' };
    const { style, text } = item as { style?: unknown; text?: unknown };
    if (!isOneOf(COACH_STYLES, style) || !styles.includes(style)) return { ok: false, reason: 'unexpected_style' };
    if (typeof text !== 'string' || !text.trim()) return { ok: false, reason: 'empty_text' };
    if (text.length > RESPONSE_MAX) return { ok: false, reason: 'too_long' };
    if (seen.has(style)) return { ok: false, reason: 'duplicate_style' };
    seen.set(style, text.trim());
  }
  if (seen.size !== styles.length) return { ok: false, reason: 'missing_style' };
  return { ok: true, value: styles.map((s) => ({ style: s, text: seen.get(s)! })) };
}
