/**
 * Anthropic implementation of LlmProvider (tech spec Part 8). Runs only inside the ai-gateway
 * Edge Function; the API key is a Supabase secret and never reaches the app.
 *
 * Model: claude-haiku-5-5 by default (tech spec 8.1), overridable with AI_MODEL. Structured output
 * through output_config.format; effort set explicitly; the stable system prompt is marked for
 * caching. Thinking is left at the model's adaptive default.
 */
import Anthropic from '@anthropic-ai/sdk';
import { ProviderError, type LlmProvider, type ModelCall, type ModelResult, type ModelStop } from './gateway.ts';

export function createAnthropicProvider(apiKey: string, model = 'claude-haiku-5-5'): LlmProvider {
  // The SDK sets the anthropic-version header itself (resolves H-03) and retries 429/5xx twice.
  const client = new Anthropic({ apiKey, timeout: 25_000, maxRetries: 2 });
  return {
    name: 'anthropic',
    model,
    async generate(call: ModelCall): Promise<ModelResult> {
      try {
        const response = await client.messages.create({
          model,
          max_tokens: call.maxTokens,
          system: [{ type: 'text', text: call.system, cache_control: { type: 'ephemeral' } }],
          messages: [{ role: 'user', content: call.user }],
          output_config: {
            effort: call.effort,
            format: { type: 'json_schema', schema: call.schema as unknown as Record<string, unknown> },
          },
          metadata: { user_id: call.userHash },
        });
        const text = response.content
          .filter((b): b is Anthropic.TextBlock => b.type === 'text')
          .map((b) => b.text)
          .join('');
        const stop: ModelStop =
          response.stop_reason === 'end_turn' || response.stop_reason === 'max_tokens' || response.stop_reason === 'refusal'
            ? response.stop_reason
            : 'other';
        return {
          text,
          stop,
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
          providerRequestId: response.id,
        };
      } catch (err) {
        if (err instanceof Anthropic.RateLimitError) {
          const retry = Number(err.headers?.get?.('retry-after'));
          throw new ProviderError('rate_limited', 'provider rate limited', Number.isFinite(retry) ? retry : undefined);
        }
        if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
          throw new ProviderError('auth', 'provider credentials rejected');
        }
        if (err instanceof Anthropic.BadRequestError) throw new ProviderError('bad_request', 'provider rejected the request');
        if (err instanceof Anthropic.APIError || err instanceof Anthropic.APIConnectionError) {
          throw new ProviderError('unavailable', 'provider unavailable');
        }
        throw err;
      }
    },
  };
}
