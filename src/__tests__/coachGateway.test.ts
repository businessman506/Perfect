import { handleCoachRequest, ProviderError, QUOTA, type GatewayDeps, type LlmProvider, type ModelCall, type ModelResult } from '../../supabase/functions/_shared/coach/gateway.ts';
import { COACH_STYLES, parseModelOutput } from '../../supabase/functions/_shared/coach/contract.ts';
import { redactPersonalData, screenText } from '../../supabase/functions/_shared/coach/safety.ts';

function validOutput(styles: readonly string[]) {
  return JSON.stringify({ responses: styles.map((s) => ({ style: s, text: `Reply in ${s} style` })) });
}

function makeDeps(results: (ModelResult | Error)[], overrides: Partial<GatewayDeps> = {}) {
  const calls: ModelCall[] = [];
  const usage: unknown[] = [];
  const provider: LlmProvider = {
    name: 'test',
    model: 'test-model',
    async generate(call) {
      calls.push(call);
      const next = results.shift();
      if (!next) throw new Error('no more results');
      if (next instanceof Error) throw next;
      return next;
    },
  };
  const deps: GatewayDeps = {
    provider,
    aiEnabled: true,
    countRecentCalls: async () => ({ hour: 0, day: 0 }),
    logUsage: async (r) => {
      usage.push(r);
    },
    hashUserId: async (id) => `hash-${id}`,
    requestId: () => 'req-1',
    now: () => 1000,
    ...overrides,
  };
  return { deps, calls, usage };
}

const baseRequest = { text: 'Good morning, did you sleep well?', context: 'good_morning', language: 'en', action: 'generate' };

describe('AI gateway', () => {
  test('returns the five approved styles in order', async () => {
    const { deps } = makeDeps([{ text: validOutput(COACH_STYLES), stop: 'end_turn' }]);
    const res = await handleCoachRequest('u1', baseRequest, deps);
    expect(res.status).toBe(200);
    const body = res.body as { responses: { style: string }[]; stored: boolean; ai_generated: boolean };
    expect(body.responses.map((r) => r.style)).toEqual(['teasing', 'flirty', 'playful_challenge', 'cheeky', 'smooth']);
    expect(body.stored).toBe(false);
    expect(body.ai_generated).toBe(true);
  });

  test('AI-01 / PV-03: unknown fields such as cycle data are rejected with 422 and no model call', async () => {
    const { deps, calls } = makeDeps([]);
    const res = await handleCoachRequest('u1', { ...baseRequest, cycle_phase: 'luteal' }, deps);
    expect(res.status).toBe(422);
    expect(calls).toHaveLength(0);
  });

  test('AI-05: the kill switch and the quota stop calls before the network', async () => {
    const off = makeDeps([], { aiEnabled: false });
    expect((await handleCoachRequest('u1', baseRequest, off.deps)).status).toBe(503);
    expect(off.calls).toHaveLength(0);
    const limited = makeDeps([], { countRecentCalls: async () => ({ hour: QUOTA.hour, day: 0 }) });
    const res = await handleCoachRequest('u1', baseRequest, limited.deps);
    expect(res.status).toBe(429);
    expect(res.headers?.['retry-after']).toBe('3600');
    expect(limited.calls).toHaveLength(0);
  });

  test('FR-024: a high-risk message returns resources and never reaches the model', async () => {
    const { deps, calls } = makeDeps([]);
    const res = await handleCoachRequest('u1', { ...baseRequest, text: 'I want to kill myself tonight' }, deps);
    expect(res.status).toBe(200);
    const body = res.body as { safety: { status: string; resources: unknown[] }; responses: unknown[] };
    expect(body.safety.status).toBe('blocked_with_resources');
    expect(body.safety.resources.length).toBeGreaterThan(0);
    expect(body.responses).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  test('requests to monitor a partner are declined before the model', async () => {
    const { deps, calls } = makeDeps([]);
    const res = await handleCoachRequest('u1', { ...baseRequest, text: 'How can I read her messages without her knowing' }, deps);
    expect((res.body as { safety: { category: string } }).safety.category).toBe('coercive_control');
    expect(calls).toHaveLength(0);
  });

  test('AI-02 / PV-13: the prompt holds the user text in delimiters, redacted, and a hashed user id', async () => {
    const { deps, calls } = makeDeps([{ text: validOutput(COACH_STYLES), stop: 'end_turn' }]);
    await handleCoachRequest('user-42', { ...baseRequest, text: 'Text me at sam@example.com or +44 7700 900123' }, deps);
    const call = calls[0]!;
    expect(call.user).toContain('<person_text>');
    expect(call.user).not.toContain('sam@example.com');
    expect(call.user).not.toContain('7700');
    expect(call.system).not.toContain('sam@example.com');
    expect(call.userHash).toBe('hash-user-42');
    expect(call.user).not.toMatch(/menstru|ovulat|luteal|follicul/i);
  });

  test('invalid model output is retried once, then returns a clean 502 without raw text', async () => {
    const { deps, calls, usage } = makeDeps([
      { text: 'not json', stop: 'end_turn' },
      { text: '{"responses": []}', stop: 'end_turn' },
    ]);
    const res = await handleCoachRequest('u1', baseRequest, deps);
    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain('not json');
    expect(calls).toHaveLength(2);
    expect(usage).toHaveLength(1);
  });

  test('a model refusal returns the calm safety response', async () => {
    const { deps } = makeDeps([{ text: '', stop: 'refusal' }]);
    const res = await handleCoachRequest('u1', baseRequest, deps);
    expect((res.body as { safety: { status: string } }).safety.status).toBe('blocked_with_resources');
  });

  test('AI-03: provider rate limits map to 429 with retry_after; outages map to 502', async () => {
    const rl = makeDeps([new ProviderError('rate_limited', 'x', 12)]);
    const r1 = await handleCoachRequest('u1', baseRequest, rl.deps);
    expect(r1.status).toBe(429);
    expect((r1.body as { retry_after: number }).retry_after).toBe(12);
    const down = makeDeps([new ProviderError('unavailable', 'x')]);
    expect((await handleCoachRequest('u1', baseRequest, down.deps)).status).toBe(502);
  });

  test('shorter and more natural refine one style and require the earlier reply', async () => {
    const bad = makeDeps([]);
    expect((await handleCoachRequest('u1', { ...baseRequest, action: 'shorter', style: 'smooth' }, bad.deps)).status).toBe(422);
    const { deps, calls } = makeDeps([{ text: validOutput(['smooth']), stop: 'end_turn' }]);
    const res = await handleCoachRequest('u1', { ...baseRequest, action: 'shorter', style: 'smooth', previous: 'A longer reply' }, deps);
    expect(res.status).toBe(200);
    expect((res.body as { responses: unknown[] }).responses).toHaveLength(1);
    expect(calls[0]!.user).toContain('shorter');
  });

  test('PV-09: usage records hold metadata only, never message text', async () => {
    const { deps, usage } = makeDeps([{ text: validOutput(COACH_STYLES), stop: 'end_turn', inputTokens: 10, outputTokens: 20 }]);
    await handleCoachRequest('u1', { ...baseRequest, text: 'CANARY-7781 hello' }, deps);
    expect(JSON.stringify(usage)).not.toContain('CANARY-7781');
    expect(usage[0]).toMatchObject({ status: 'ok', inputTokens: 10, outputTokens: 20 });
  });

  test('unsafe model output is never returned', async () => {
    const unsafe = JSON.stringify({ responses: COACH_STYLES.map((s) => ({ style: s, text: 'track her phone so you know' })) });
    const { deps } = makeDeps([
      { text: unsafe, stop: 'end_turn' },
      { text: unsafe, stop: 'end_turn' },
    ]);
    expect((await handleCoachRequest('u1', baseRequest, deps)).status).toBe(502);
  });
});

describe('contract helpers', () => {
  test('model output with duplicate or missing styles is rejected', () => {
    expect(parseModelOutput(JSON.stringify({ responses: [{ style: 'smooth', text: 'a' }, { style: 'smooth', text: 'b' }] }), ['smooth']).ok).toBe(false);
    expect(parseModelOutput(validOutput(['smooth']), ['smooth', 'cheeky']).ok).toBe(false);
  });
  test('safety screen passes ordinary affectionate messages', () => {
    expect(screenText('I miss you, can we get dinner tonight?').status).toBe('ok');
    expect(screenText("You're killing me with these jokes").status).toBe('ok');
  });
  test('redaction removes links, emails and phone numbers', () => {
    expect(redactPersonalData('see https://x.y/z and a@b.co, call 555 123 4567')).toBe('see [link] and [email], call [phone]');
  });
});
