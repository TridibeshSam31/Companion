// @vitest-environment node
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BrowserPipeServer } from '../../src/main/browser/named-pipe-server';
import { CompanionSqliteDatabase } from '../../src/main/database/sqlite-database';
import { BrowserSessionEngine } from '../../src/main/monitoring/browser-session-engine';
import { SessionEngine } from '../../src/main/monitoring/session-engine';

const rootDir = resolve(__dirname, '../..');
const nativeHostExe = existsSync(resolve(rootDir, 'dist/native/companion-native-host.exe'))
  ? resolve(rootDir, 'dist/native/companion-native-host.exe')
  : resolve(rootDir, 'native/native-host/target/release/companion-native-host.exe');
const activityMonitorExe = existsSync(
  resolve(rootDir, 'dist/native/companion-activity-monitor.exe'),
)
  ? resolve(rootDir, 'dist/native/companion-activity-monitor.exe')
  : resolve(rootDir, 'native/activity-monitor/target/release/companion-activity-monitor.exe');

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function encodeNativeFrame(payload: unknown): Buffer {
  const json = Buffer.from(JSON.stringify(payload), 'utf8');
  const header = Buffer.alloc(4);
  header.writeUInt32LE(json.length, 0);
  return Buffer.concat([header, json]);
}

class NativeFrameDecoder {
  private buffer = Buffer.alloc(0);

  public push(chunk: Buffer): unknown[] {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    const messages: unknown[] = [];
    while (this.buffer.length >= 4) {
      const len = this.buffer.readUInt32LE(0);
      if (this.buffer.length < 4 + len) {
        break;
      }
      const body = this.buffer.subarray(4, 4 + len).toString('utf8');
      this.buffer = this.buffer.subarray(4 + len);
      messages.push(JSON.parse(body));
    }
    return messages;
  }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        // Ignore transient Windows handle release delay
      }
    }
  }
});

describe('Real Windows Rust Binary & Native Messaging Pipe Integration', () => {
  it('spawns real companion-activity-monitor.exe and receives monitor_started + heartbeat/foreground telemetry on Windows', async () => {
    expect(existsSync(activityMonitorExe)).toBe(true);

    const events: Array<{ type: string }> = [];
    await new Promise<void>((resolveTest, rejectTest) => {
      const child = spawn(
        activityMonitorExe,
        ['--polling-ms', '250', '--heartbeat-ms', '5000', '--idle-seconds', '3600'],
        {
          stdio: ['pipe', 'pipe', 'pipe'],
        },
      );
      let outBuf = '';
      const timeout = setTimeout(() => {
        child.kill();
        rejectTest(new Error('Timed out waiting for companion-activity-monitor.exe stdout'));
      }, 8500);

      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk: string) => {
        outBuf += chunk;
        const lines = outBuf.split(/\r?\n/);
        outBuf = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          const parsed = JSON.parse(line) as { type: string };
          events.push(parsed);
          if (
            parsed.type === 'foreground_changed' ||
            parsed.type === 'idle_started' ||
            parsed.type === 'heartbeat'
          ) {
            clearTimeout(timeout);
            child.once('close', () => resolveTest());
            child.stdin.write(
              JSON.stringify({
                protocol_version: 1,
                command: 'shutdown',
              }) + '\n',
            );
            child.stdin.end();
            setTimeout(() => {
              if (!child.killed) {
                child.kill();
              }
            }, 400);
          }
        }
      });

      child.once('error', (err) => {
        clearTimeout(timeout);
        rejectTest(err);
      });
    });

    expect(events.some((e) => e.type === 'monitor_started')).toBe(true);
    expect(
      events.some(
        (e) =>
          e.type === 'foreground_changed' ||
          e.type === 'idle_started' ||
          e.type === 'heartbeat',
      ),
    ).toBe(true);
  }, 12000);

  it('bridges real companion-native-host.exe over authenticated Windows Named Pipe into BrowserSessionEngine & SQLite', async () => {
    expect(existsSync(nativeHostExe)).toBe(true);

    const dir = makeTempDir('companion-win-e2e-');
    const db = new CompanionSqliteDatabase(join(dir, 'companion.db'));
    await db.initialize();

    let monoMs = 0;
    let currentIso = '2026-12-09T09:00:00.000Z';
    const clock = {
      monotonicMs: () => monoMs,
      nowIso: () => currentIso,
    };

    let browserEngine: BrowserSessionEngine | null = null;
    const sessionEngine = new SessionEngine(db, clock, (endedAtIso, endReason) => {
      browserEngine?.closeActiveDomainForParentEvent(endedAtIso, endReason);
    });
    browserEngine = new BrowserSessionEngine(db, sessionEngine);

    // Scenario setup: OS focuses Chrome at 09:00:00
    sessionEngine.processEvent({
      protocol_version: 1,
      event_id: 'e2e-win-chrome',
      type: 'foreground_changed',
      timestamp: '2026-12-09T09:00:00.000Z',
      payload: { process_id: 4001, executable: 'chrome.exe', application_id: 'chrome' },
    });

    let pipeEventResolve: (() => void) | null = null;
    let expectedEventsRemaining = 0;

    const pipeServer = new BrowserPipeServer({
      userDataDir: dir,
      onBrowserEvent: (event) => {
        browserEngine?.processEvent(event);
        if (expectedEventsRemaining > 0) {
          expectedEventsRemaining -= 1;
          if (expectedEventsRemaining === 0 && pipeEventResolve) {
            pipeEventResolve();
            pipeEventResolve = null;
          }
        }
      },
      onControlCommand: () => {},
      getStatusPayload: () => ({
        type: 'companion_status',
        connected: true,
        tracking_enabled: true,
        browser_tracking_enabled: true,
        paused: false,
        today_browser_seconds: 0,
        excluded_domains: [],
      }),
    });

    await pipeServer.start();

    try {
      const receivedFromHost: Array<Record<string, unknown>> = [];
      const child = spawn(nativeHostExe, [], {
        env: {
          ...process.env,
          COMPANION_AUTH_FILE: pipeServer.getAuthFilePath(),
        },
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      const decoder = new NativeFrameDecoder();
      await new Promise<void>((resolveConnected, rejectConnected) => {
        const timeout = setTimeout(() => {
          rejectConnected(new Error('Timed out waiting for companion_status from native host'));
        }, 5000);

        child.stdout.on('data', (chunk: Buffer) => {
          const msgs = decoder.push(chunk);
          for (const msg of msgs) {
            const record = msg as Record<string, unknown>;
            receivedFromHost.push(record);
            if (record.type === 'companion_status' && record.connected === true) {
              clearTimeout(timeout);
              resolveConnected();
            }
          }
        });
        child.once('error', (err) => {
          clearTimeout(timeout);
          rejectConnected(err);
        });
      });

      // Wait for Scenario 1..4 native frames sent through real companion-native-host.exe -> Named Pipe
      const sendAndAwaitPipeEvents = (frames: unknown[]) =>
        new Promise<void>((resolveBatch, rejectBatch) => {
          expectedEventsRemaining = frames.length;
          const timeout = setTimeout(() => {
            rejectBatch(new Error('Timed out waiting for pipe events from companion-native-host.exe'));
          }, 5000);
          pipeEventResolve = () => {
            clearTimeout(timeout);
            resolveBatch();
          };
          for (const frame of frames) {
            child.stdin.write(encodeNativeFrame(frame));
          }
        });

      // 09:00 GitHub (15m), 09:15 YouTube (10m), 09:25 Google Docs (20m) + background tab rejected
      await sendAndAwaitPipeEvents([
        {
          protocol_version: 1,
          event_id: 'e2e-br-conn',
          type: 'browser_connected',
          timestamp: '2026-12-09T09:00:00.000Z',
          payload: { browser: 'chrome' },
        },
        {
          protocol_version: 1,
          event_id: 'e2e-br-1',
          type: 'browser_domain_changed',
          timestamp: '2026-12-09T09:00:00.000Z',
          payload: { browser: 'chrome', domain: 'github.com', window_focused: true, tab_active: true },
        },
        {
          protocol_version: 1,
          event_id: 'e2e-br-bg-ignored',
          type: 'browser_domain_changed',
          timestamp: '2026-12-09T09:05:00.000Z',
          payload: { browser: 'chrome', domain: 'reddit.com', window_focused: true, tab_active: false },
        },
        {
          protocol_version: 1,
          event_id: 'e2e-br-2',
          type: 'browser_domain_changed',
          timestamp: '2026-12-09T09:15:00.000Z',
          payload: { browser: 'chrome', domain: 'youtube.com', window_focused: true, tab_active: true },
        },
        {
          protocol_version: 1,
          event_id: 'e2e-br-3',
          type: 'browser_domain_changed',
          timestamp: '2026-12-09T09:25:00.000Z',
          payload: { browser: 'chrome', domain: 'docs.google.com', window_focused: true, tab_active: true },
        },
      ]);

      // 09:45 Lock Windows -> closes Chrome + Google Docs safely
      monoMs = 2700_000;
      currentIso = '2026-12-09T09:45:00.000Z';
      sessionEngine.processEvent({
        protocol_version: 1,
        event_id: 'e2e-lock',
        type: 'workstation_locked',
        timestamp: '2026-12-09T09:45:00.000Z',
        payload: {},
      });

      // Close host cleanly
      child.stdin.end();
      await new Promise<void>((resolveExit) => {
        child.once('close', () => resolveExit());
        setTimeout(() => {
          if (!child.killed) child.kill();
          resolveExit();
        }, 500);
      });

      const summary = db.getTodaySummary('2026-12-09T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
      // 45 minutes Chrome total = 2700s; zero double counting and reddit.com (background tab) excluded
      expect(summary.activeSeconds).toBe(2700);
      expect(summary.browserActiveSeconds).toBe(2700);

      const sites = db.getWebsitesSummary('2026-12-09T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
      expect(sites.map((s) => [s.domain, s.totalSeconds])).toEqual([
        ['docs.google.com', 1200],
        ['github.com', 900],
        ['youtube.com', 600],
      ]);
      expect(receivedFromHost[0]?.type).toBe('companion_status');
    } finally {
      await pipeServer.stop();
      db.close();
    }
  }, 15000);

  it('reports host_status connected=false cleanly when Companion Named Pipe is unavailable', async () => {
    expect(existsSync(nativeHostExe)).toBe(true);
    const missingAuthDir = makeTempDir('companion-missing-');

    const statusMsg = await new Promise<Record<string, unknown>>((resolveMsg, rejectMsg) => {
      const child = spawn(nativeHostExe, [], {
        env: {
          ...process.env,
          COMPANION_AUTH_FILE: join(missingAuthDir, 'nonexistent-auth.json'),
          APPDATA: missingAuthDir,
        },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      const decoder = new NativeFrameDecoder();
      const timeout = setTimeout(() => {
        child.kill();
        rejectMsg(new Error('Timed out waiting for host_status frame'));
      }, 5000);

      child.stdout.on('data', (chunk: Buffer) => {
        const msgs = decoder.push(chunk);
        if (msgs.length > 0) {
          clearTimeout(timeout);
          child.stdin.end();
          setTimeout(() => {
            if (!child.killed) child.kill();
            resolveMsg(msgs[0] as Record<string, unknown>);
          }, 100);
        }
      });

      // Trigger a stdin native frame while disconnected so host emits host_status connected:false
      child.stdin.write(
        encodeNativeFrame({
          protocol_version: 1,
          event_id: 'disc-1',
          type: 'browser_connected',
          timestamp: '2026-12-09T09:00:00.000Z',
          payload: { browser: 'chrome' },
        }),
      );
    });

    expect(statusMsg.type).toBe('host_status');
    expect(statusMsg.connected).toBe(false);
  }, 10000);
});
