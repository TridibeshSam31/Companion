import type { AiProviderKind } from '@shared/types';
import type {
  AiDailyPromptPayload,
  AiGenerationResponse,
  AiWeeklyPromptPayload,
} from './ai.types';

export interface AiInsightProvider {
  readonly kind: AiProviderKind;
  readonly model: string;
  generateDailyInsights(
    systemPrompt: string,
    payload: AiDailyPromptPayload,
    signal?: AbortSignal
  ): Promise<AiGenerationResponse>;
  generateWeeklyInsights(
    systemPrompt: string,
    payload: AiWeeklyPromptPayload,
    signal?: AbortSignal
  ): Promise<AiGenerationResponse>;
}
