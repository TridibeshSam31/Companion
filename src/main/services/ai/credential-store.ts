export interface SafeStorageAdapter {
  isEncryptionAvailable: () => boolean;
  encryptString: (plainText: string) => Buffer;
  decryptString: (cipherBuffer: Buffer) => string;
}

function resolveElectronSafeStorage(): SafeStorageAdapter | null {
  try {
    // Dynamic require so pure Node Vitest suites can import without Electron runtime.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const electronMod = require('electron') as { safeStorage?: SafeStorageAdapter };
    return electronMod?.safeStorage ?? null;
  } catch {
    return null;
  }
}

export class SecureCredentialStore {
  private readonly adapterProvider: () => SafeStorageAdapter | null;

  constructor(adapter?: SafeStorageAdapter) {
    this.adapterProvider = adapter ? () => adapter : resolveElectronSafeStorage;
  }

  public isAvailable(): boolean {
    const adapter = this.adapterProvider();
    return Boolean(adapter && adapter.isEncryptionAvailable());
  }

  public encryptSecret(secret: string): string {
    const trimmed = secret.trim();
    if (!trimmed) {
      throw new Error('API key cannot be empty.');
    }
    const adapter = this.adapterProvider();
    if (!adapter || !adapter.isEncryptionAvailable()) {
      throw new Error(
        'OS credential encryption (Windows DPAPI / Electron safeStorage) is unavailable; refusing to store API key in plaintext.'
      );
    }
    return adapter.encryptString(trimmed).toString('base64');
  }

  public decryptSecret(encryptedBase64: string): string {
    const adapter = this.adapterProvider();
    if (!adapter || !adapter.isEncryptionAvailable()) {
      throw new Error('OS credential encryption is unavailable for decryption.');
    }
    const buf = Buffer.from(encryptedBase64, 'base64');
    return adapter.decryptString(buf);
  }
}
