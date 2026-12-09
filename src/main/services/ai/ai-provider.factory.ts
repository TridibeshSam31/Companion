import type { AiSettings } from '@shared/types';
import type { AiInsightProvider } from './ai-provider.interface';
import { AiProviderError } from './ai.types';
import { SecureCredentialStore } from './credential-store';
import { OpenAiInsightProvider } from './openai.provider';

export interface AiProviderFactoryOptions {
  credentialStore: SecureCredentialStore;
  getEncryptedApiKey: () => string | null;
  overrideProvider?: AiInsightProvider | null;
}

export class AiProviderFactory {
  private readonly options: AiProviderFactoryOptions;

  constructor(options: AiProviderFactoryOptions) {
    this.options = options;
  }

  public createProvider(settings: AiSettings): AiInsightProvider {
    if (!settings.enabled || !settings.consentGiven) {
      throw new AiProviderError(
        'consent_required',
        'AI insight generation requires explicit user opt-in and consent.'
      );
    }

    if (this.options.overrideProvider) {
      return this.options.overrideProvider;
    }

    if (settings.provider === 'none') {
      throw new AiProviderError(
        'provider_unavailable',
        'No external AI provider is selected in Settings.'
      );
    }

    if (settings.provider === 'openai') {
      const encrypted = this.options.getEncryptedApiKey();
      if (!encrypted) {
        throw new AiProviderError(
          'invalid_credentials',
          'OpenAI API key has not been configured.'
        );
      }
      const apiKey = this.options.credentialStore.decryptSecret(encrypted);
      return new OpenAiInsightProvider({
        apiKey,
        model: settings.model,
      });
    }

    throw new AiProviderError(
      'provider_unavailable',
      `Unsupported AI provider: ${String(settings.provider)}`
    );
  }
}
