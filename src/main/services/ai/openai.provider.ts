import type { AiInsightProvider } from './ai-provider.interface';
import {
  AiProviderError,
  type AiDailyPromptPayload,
  type AiGenerationResponse,
  type AiWeeklyPromptPayload,
} from './ai.types';

export interface OpenAiProviderOptions {
  apiKey: string;
  model?: string;
  endpointUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export class OpenAiInsightProvider implements AiInsightProvider {
  public readonly kind = 'openai' as const;
  public readonly model: string;
  private readonly apiKey: string;
  private readonly endpointUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: OpenAiProviderOptions) {
    this.apiKey = options.apiKey.trim();
    this.model = (options.model ?? 'gpt-4o-mini').trim() || 'gpt-4o-mini';
    this.endpointUrl =
      options.endpointUrl ?? 'https://api.openai.com/v1/chat/completions';
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  public async generateDailyInsights(
    systemPrompt: string,
    payload: AiDailyPromptPayload,
    externalSignal?: AbortSignal
  ): Promise<AiGenerationResponse> {
    return this.callChatCompletions(
      systemPrompt,
      JSON.stringify(payload),
      externalSignal
    );
  }

  public async generateWeeklyInsights(
    systemPrompt: string,
    payload: AiWeeklyPromptPayload,
    externalSignal?: AbortSignal
  ): Promise<AiGenerationResponse> {
    return this.callChatCompletions(
      systemPrompt,
      JSON.stringify(payload),
      externalSignal
    );
  }

  private async callChatCompletions(
    systemPrompt: string,
    userJson: string,
    externalSignal?: AbortSignal
  ): Promise<AiGenerationResponse> {
    if (!this.apiKey) {
      throw new AiProviderError(
        'invalid_credentials',
        'No API key configured for OpenAI provider.'
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const onExternalAbort = () => controller.abort();
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const response = await this.fetchImpl(this.endpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userJson },
          ],
        }),
        signal: controller.signal,
      });

      if (response.status === 401 || response.status === 403) {
        throw new AiProviderError(
          'invalid_credentials',
          'AI provider rejected the configured API credentials.'
        );
      }
      if (response.status === 429) {
        throw new AiProviderError(
          'rate_limited',
          'AI provider rate limit exceeded. Try again shortly.'
        );
      }
      if (!response.ok) {
        throw new AiProviderError(
          'provider_error',
          `AI provider returned HTTP ${response.status}.`
        );
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string | null } }>;
      };
      const rawText = data.choices?.[0]?.message?.content?.trim();
      if (!rawText) {
        throw new AiProviderError(
          'malformed_output',
          'AI provider returned an empty response.'
        );
      }

      return {
        provider: this.kind,
        model: this.model,
        rawText,
      };
    } catch (err) {
      if (err instanceof AiProviderError) {
        throw err;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        throw new AiProviderError(
          'timeout',
          `AI provider request timed out after ${this.timeoutMs}ms.`
        );
      }
      throw new AiProviderError(
        'network_unavailable',
        `Unable to reach AI provider: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  }
}
