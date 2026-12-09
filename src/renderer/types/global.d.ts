import type { CompanionBridgeApi } from '@shared/ipc';

declare global {
  interface Window {
    companionApi?: CompanionBridgeApi;
  }
}

export {};
