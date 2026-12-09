import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { join } from 'node:path';
import {
  MAX_BROWSER_MESSAGE_BYTES,
  parseBrowserEvent,
  type BrowserEvent,
} from '@shared/browser-protocol';

export interface CompanionStatusPush {
  type: 'companion_status';
  connected: boolean;
  tracking_enabled: boolean;
  browser_tracking_enabled: boolean;
  paused: boolean;
  today_browser_seconds: number;
  excluded_domains: string[];
}

export interface BrowserPipeServerOptions {
  userDataDir: string;
  pipeName?: string;
  onBrowserEvent: (event: BrowserEvent) => void;
  onControlCommand: (command: 'open_dashboard' | 'pause' | 'resume') => void;
  getStatusPayload: () => CompanionStatusPush;
}

export function buildUserScopedPipeName(userDataDir: string): string {
  const hash = createHash('sha256').update(userDataDir).digest('hex').slice(0, 16);
  if (process.platform === 'win32') {
    return `\\\\.\\pipe\\companion-browser-${hash}`;
  }
  return join(userDataDir, `companion-browser-${hash}.sock`);
}

function safeTokenEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

export class BrowserPipeServer {
  private readonly userDataDir: string;
  private readonly pipeName: string;
  private readonly authFilePath: string;
  private readonly authToken: string;
  private readonly options: BrowserPipeServerOptions;

  private server: net.Server | null = null;
  private readonly authenticatedClients = new Set<net.Socket>();

  constructor(options: BrowserPipeServerOptions) {
    this.options = options;
    this.userDataDir = options.userDataDir;
    this.pipeName = options.pipeName ?? buildUserScopedPipeName(options.userDataDir);
    this.authFilePath = join(options.userDataDir, 'browser-ipc-auth.json');
    this.authToken = randomBytes(32).toString('hex');
  }

  public getPipeName(): string {
    return this.pipeName;
  }

  public getAuthFilePath(): string {
    return this.authFilePath;
  }

  public getAuthToken(): string {
    return this.authToken;
  }

  public hasAuthenticatedClient(): boolean {
    return this.authenticatedClients.size > 0;
  }

  public async start(): Promise<void> {
    if (this.server) {
      return;
    }
    mkdirSync(this.userDataDir, { recursive: true });
    writeFileSync(
      this.authFilePath,
      JSON.stringify({
        pipeName: this.pipeName,
        authToken: this.authToken,
        pid: process.pid,
        updatedAt: new Date().toISOString(),
      }),
      { encoding: 'utf8', mode: 0o600 }
    );

    await new Promise<void>((resolvePromise, rejectPromise) => {
      const srv = net.createServer((socket) => {
        this.handleClientSocket(socket);
      });

      srv.once('error', (err) => {
        if (!this.server) {
          rejectPromise(err);
        } else {
          console.warn('[BrowserPipeServer] Server error:', err.message);
        }
      });

      srv.listen(this.pipeName, () => {
        this.server = srv;
        resolvePromise();
      });
    });
  }

  private handleClientSocket(socket: net.Socket): void {
    let authenticated = false;
    let buffer = '';

    const authTimeout = setTimeout(() => {
      if (!authenticated && !socket.destroyed) {
        socket.destroy();
      }
    }, 3000);

    socket.setEncoding('utf8');

    socket.on('data', (chunk: string) => {
      buffer += chunk;
      if (Buffer.byteLength(buffer, 'utf8') > MAX_BROWSER_MESSAGE_BYTES * 4) {
        socket.destroy();
        return;
      }

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
          continue;
        }
        if (Buffer.byteLength(trimmed, 'utf8') > MAX_BROWSER_MESSAGE_BYTES) {
          continue;
        }

        let parsed: unknown;
        try {
          parsed = JSON.parse(trimmed);
        } catch {
          if (!authenticated) {
            socket.destroy();
            return;
          }
          continue;
        }

        if (!authenticated) {
          const hello = parsed as Record<string, unknown>;
          if (
            hello &&
            hello.protocol_version === 1 &&
            hello.type === 'host_hello' &&
            typeof hello.auth_token === 'string' &&
            safeTokenEquals(hello.auth_token, this.authToken)
          ) {
            authenticated = true;
            clearTimeout(authTimeout);
            this.authenticatedClients.add(socket);
            this.sendStatusToSocket(socket, this.options.getStatusPayload());
          } else {
            clearTimeout(authTimeout);
            socket.destroy();
            return;
          }
          continue;
        }

        const msgObj = parsed as Record<string, unknown>;
        if (
          msgObj &&
          msgObj.protocol_version === 1 &&
          typeof msgObj.command === 'string'
        ) {
          if (
            msgObj.command === 'open_dashboard' ||
            msgObj.command === 'pause' ||
            msgObj.command === 'resume'
          ) {
            this.options.onControlCommand(msgObj.command);
          }
          continue;
        }

        const eventResult = parseBrowserEvent(parsed);
        if (eventResult.ok) {
          this.options.onBrowserEvent(eventResult.event);
        }
      }
    });

    const cleanup = () => {
      clearTimeout(authTimeout);
      this.authenticatedClients.delete(socket);
    };

    socket.on('close', cleanup);
    socket.on('error', cleanup);
  }

  private sendStatusToSocket(socket: net.Socket, payload: CompanionStatusPush): void {
    if (socket.destroyed || !socket.writable) {
      return;
    }
    try {
      socket.write(`${JSON.stringify(payload)}\n`);
    } catch {
      // Ignore closed socket writes.
    }
  }

  public broadcastStatus(payload: CompanionStatusPush): void {
    for (const client of this.authenticatedClients) {
      this.sendStatusToSocket(client, payload);
    }
  }

  public async stop(): Promise<void> {
    for (const client of this.authenticatedClients) {
      try {
        client.destroy();
      } catch {
        // Ignore socket destroy errors.
      }
    }
    this.authenticatedClients.clear();

    if (this.server) {
      const srv = this.server;
      this.server = null;
      await new Promise<void>((resolvePromise) => {
        srv.close(() => resolvePromise());
      });
    }

    try {
      rmSync(this.authFilePath, { force: true });
    } catch {
      // Ignore cleanup errors.
    }
  }
}
