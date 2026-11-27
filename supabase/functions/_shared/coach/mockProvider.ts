/**
 * Deterministic provider for CI and local function tests only (tech spec 5.3: "The model provider
 * is a mock in CI"). It is selected with AI_PROVIDER=mock and is refused when APP_ENV=production.
 * Its replies are labelled as test output so they can never pass for real Coach responses.
 */
import { STYLE_LABELS, type CoachStyle } from './contract.ts';
import type { LlmProvider, ModelCall, ModelResult } from './gateway.ts';

export function createMockProvider(): LlmProvider {
  return {
    name: 'mock',
    model: 'mock-coach-v1',
    async generate(call: ModelCall): Promise<ModelResult> {
      const styles = (call.schema.properties.responses.items.properties.style.enum as readonly CoachStyle[]) ?? [];
      return {
        stop: 'end_turn',
        text: JSON.stringify({
          responses: styles.map((s) => ({ style: s, text: `[Test reply, ${STYLE_LABELS[s]}] This is not a real Coach response.` })),
        }),
        inputTokens: 0,
        outputTokens: 0,
      };
    },
  };
}
