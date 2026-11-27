/**
 * Supabase Edge Function: ai-gateway. The only caller of the LLM (ADR-05).
 * Deploy: supabase functions deploy ai-gateway
 * Secrets: ANTHROPIC_API_KEY, AI_PROVIDER (anthropic|mock), AI_MODEL, AI_ENABLED, APP_ENV.
 * SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by the platform.
 *
 * NOT YET DEPLOYED OR RUN: no Supabase project or Anthropic key exists for this repository yet.
 */
import { createClient } from '@supabase/supabase-js';
import { createAnthropicProvider } from '../_shared/coach/anthropicProvider.ts';
import { handleCoachRequest, type LlmProvider } from '../_shared/coach/gateway.ts';
import { createMockProvider } from '../_shared/coach/mockProvider.ts';

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

const env = (k: string) => Deno.env.get(k) ?? '';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, idempotency-key, x-client-info, apikey',
  'access-control-allow-methods': 'POST, OPTIONS',
};

function selectProvider(): LlmProvider {
  const kind = env('AI_PROVIDER') || 'anthropic';
  if (kind === 'mock') {
    if (env('APP_ENV') === 'production') throw new Error('The mock provider is not allowed in production.');
    return createMockProvider();
  }
  const key = env('ANTHROPIC_API_KEY');
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set.');
  return createAnthropicProvider(key, env('AI_MODEL') || undefined);
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...CORS, ...headers } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const requestId = crypto.randomUUID();
  if (req.method !== 'POST') return json(405, { status: 405, code: 'bad_request', title: 'Use POST.', request_id: requestId });

  const authHeader = req.headers.get('authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return json(401, { status: 401, code: 'unauthenticated', title: 'Sign in first.', request_id: requestId });
  }
  const userClient = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return json(401, { status: 401, code: 'unauthenticated', title: 'Sign in first.', request_id: requestId });
  }
  const userId = userData.user.id;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(400, { status: 400, code: 'bad_request', title: 'Malformed JSON.', request_id: requestId });
  }

  let provider: LlmProvider;
  try {
    provider = selectProvider();
  } catch {
    return json(503, { status: 503, code: 'maintenance', title: 'Coach is not configured.', request_id: requestId });
  }

  const service = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const salt = env('AI_USER_HASH_SALT');

  const result = await handleCoachRequest(userId, body, {
    provider,
    aiEnabled: env('AI_ENABLED') !== 'false',
    requestId: () => requestId,
    now: () => Date.now(),
    hashUserId: (id) => sha256Hex(`${salt}:${id}`),
    async countRecentCalls(id) {
      const since = (ms: number) => new Date(Date.now() - ms).toISOString();
      const hour = await service.schema('core').from('ai_usage_events').select('id', { count: 'exact', head: true })
        .eq('user_id', id).gte('created_at', since(3_600_000)).like('status', 'ok%');
      const day = await service.schema('core').from('ai_usage_events').select('id', { count: 'exact', head: true })
        .eq('user_id', id).gte('created_at', since(86_400_000));
      return { hour: hour.count ?? 0, day: day.count ?? 0 };
    },
    async logUsage(r) {
      // Metadata only. Message text is never logged (tech spec 3.3 rule 5, PV-09).
      await service.schema('core').from('ai_usage_events').insert({
        user_id: r.userId,
        intent: r.intent,
        provider: r.provider,
        model: r.model,
        prompt_version: r.promptVersion,
        status: r.status,
        input_tokens: r.inputTokens ?? null,
        output_tokens: r.outputTokens ?? null,
        latency_ms: r.latencyMs,
        provider_request_id: r.providerRequestId ?? null,
      });
    },
  });
  console.log(JSON.stringify({ request_id: requestId, status: result.status }));
  return json(result.status, result.body, result.headers);
});
