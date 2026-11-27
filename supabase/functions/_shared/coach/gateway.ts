/**
 * AI gateway orchestration for POST /v1/coach/messages (tech spec 3.3, 8.4, 8.9).
 * Pure with injected dependencies, so every rule is unit-tested without a network (AI-01..AI-05).
 *
 * Order: kill switch -> closed-schema validation (422) -> quota (429) -> input safety screen
 * (blocked messages never reach the model) -> redaction -> model call -> stop_reason handling ->
 * schema validation with one retry -> output safety screen -> usage log (no text) -> response.
 */
import { parseCoachRequest, parseModelOutput, requestedStyles, outputJsonSchema, type CoachResponse, type CoachStyle } from './contract.ts';
import { buildUserMessage, maxTokensFor, PROMPT_VERSION, SYSTEM_PROMPT } from './prompt.ts';
import { redactPersonalData, safetyResponse, screenText } from './safety.ts';

export interface ModelCall {
  system: string;
  user: string;
  maxTokens: number;
  effort: 'low' | 'medium';
  schema: ReturnType<typeof outputJsonSchema>;
  userHash: string;
}

export type ModelStop = 'end_turn' | 'max_tokens' | 'refusal' | 'other';

export interface ModelResult {
  text: string;
  stop: ModelStop;
  inputTokens?: number;
  outputTokens?: number;
  providerRequestId?: string;
}

export class ProviderError extends Error {
  constructor(
    readonly kind: 'rate_limited' | 'unavailable' | 'bad_request' | 'auth',
    message: string,
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

/** Provider-agnostic interface (ADR-05). Anthropic is the first implementation. */
export interface LlmProvider {
  readonly name: string;
  readonly model: string;
  generate(call: ModelCall): Promise<ModelResult>;
}

export interface UsageRecord {
  userId: string;
  intent: string;
  provider: string;
  model: string;
  promptVersion: string;
  status: string;
  inputTokens?: number;
  outputTokens?: number;
  latencyMs: number;
  providerRequestId?: string;
}

export interface GatewayDeps {
  provider: LlmProvider;
  aiEnabled: boolean;
  /** Returns the number of model calls in the last hour and day for this user. */
  countRecentCalls(userId: string): Promise<{ hour: number; day: number }>;
  logUsage(record: UsageRecord): Promise<void>;
  hashUserId(userId: string): Promise<string>;
  requestId(): string;
  now(): number;
}

/** Placeholder limits [T] (tech spec 3.5 and 8.7): 30 per hour, 200 per day. */
export const QUOTA = { hour: 30, day: 200 } as const;

export interface GatewayResult {
  status: number;
  body: CoachResponse | Problem;
  headers?: Record<string, string>;
}

export interface Problem {
  status: number;
  code: string;
  title: string;
  detail?: string;
  request_id: string;
  retry_after?: number;
  issues?: { field: string; message: string }[];
}

function problem(status: number, code: string, title: string, requestId: string, extra: Partial<Problem> = {}): GatewayResult {
  const headers: Record<string, string> = { 'content-type': 'application/problem+json' };
  if (extra.retry_after) headers['retry-after'] = String(extra.retry_after);
  return { status, headers, body: { status, code, title, request_id: requestId, ...extra } };
}

export async function handleCoachRequest(userId: string, body: unknown, deps: GatewayDeps): Promise<GatewayResult> {
  const requestId = deps.requestId();
  if (!deps.aiEnabled) return problem(503, 'maintenance', 'Coach is switched off right now.', requestId);

  const parsed = parseCoachRequest(body);
  if (!parsed.ok) return problem(422, 'invalid', 'The request was not valid.', requestId, { issues: parsed.issues });
  const req = parsed.value;

  const counts = await deps.countRecentCalls(userId);
  if (counts.hour >= QUOTA.hour || counts.day >= QUOTA.day) {
    return problem(429, 'rate_limited', "You've reached the Coach limit for now.", requestId, {
      retry_after: counts.hour >= QUOTA.hour ? 3600 : 86_400,
    });
  }

  const screened = screenText(`${req.text}\n${req.previous ?? ''}`);
  if (screened.status !== 'ok' && screened.category) {
    await deps.logUsage({
      userId,
      intent: `coach.${req.action}`,
      provider: deps.provider.name,
      model: 'none',
      promptVersion: PROMPT_VERSION,
      status: `safety_${screened.category}`,
      latencyMs: 0,
    });
    const body: CoachResponse = {
      request_id: requestId,
      safety: safetyResponse(screened.category, req.language),
      responses: [],
      stored: false,
      ai_generated: true,
    };
    return { status: 200, body };
  }

  const styles: CoachStyle[] = requestedStyles(req);
  const call: ModelCall = {
    system: SYSTEM_PROMPT,
    user: buildUserMessage(req, styles, redactPersonalData(req.text), req.previous ? redactPersonalData(req.previous) : undefined),
    maxTokens: maxTokensFor(req),
    effort: 'low',
    schema: outputJsonSchema(styles),
    userHash: await deps.hashUserId(userId),
  };

  const started = deps.now();
  let lastStatus = 'error';
  let usage: Pick<ModelResult, 'inputTokens' | 'outputTokens' | 'providerRequestId'> = {};
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await deps.provider.generate(call);
      usage = {
        inputTokens: (usage.inputTokens ?? 0) + (result.inputTokens ?? 0),
        outputTokens: (usage.outputTokens ?? 0) + (result.outputTokens ?? 0),
        providerRequestId: result.providerRequestId,
      };
      if (result.stop === 'refusal') {
        lastStatus = 'refusal';
        const body: CoachResponse = {
          request_id: requestId,
          safety: {
            status: 'blocked_with_resources',
            message: "Coach can't help with this one. Try saying it in your own words, or ask about something else.",
            resources: [],
          },
          responses: [],
          stored: false,
          ai_generated: true,
        };
        return { status: 200, body };
      }
      if (result.stop === 'other') {
        lastStatus = 'unexpected_stop';
        continue;
      }
      const out = parseModelOutput(result.text, styles);
      if (!out.ok) {
        lastStatus = `invalid_output_${out.reason}`;
        continue; // one retry, then a clean error (tech spec 3.3 rule 2)
      }
      const unsafe = out.value.find((r) => screenText(r.text).status !== 'ok');
      if (unsafe) {
        lastStatus = 'output_blocked';
        continue;
      }
      lastStatus = 'ok';
      const body: CoachResponse = {
        request_id: requestId,
        safety: { status: 'ok', resources: [] },
        responses: out.value,
        stored: false,
        ai_generated: true,
        ...(result.stop === 'max_tokens' ? { truncated: true } : {}),
      };
      return { status: 200, body };
    }
    return problem(502, 'ai_unavailable', 'Coach could not write a reply. Try again.', requestId);
  } catch (err) {
    if (err instanceof ProviderError) {
      lastStatus = `provider_${err.kind}`;
      if (err.kind === 'rate_limited') {
        return problem(429, 'rate_limited', 'Coach is busy. Try again shortly.', requestId, { retry_after: err.retryAfter ?? 30 });
      }
    } else {
      lastStatus = 'provider_exception';
    }
    return problem(502, 'ai_unavailable', 'Coach is resting. Try again shortly.', requestId);
  } finally {
    await deps.logUsage({
      userId,
      intent: `coach.${req.action}`,
      provider: deps.provider.name,
      model: deps.provider.model,
      promptVersion: PROMPT_VERSION,
      status: lastStatus,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      latencyMs: deps.now() - started,
      providerRequestId: usage.providerRequestId,
    }).catch(() => undefined);
  }
}
