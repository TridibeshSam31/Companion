// @vitest-environment node
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { CompanionSqliteDatabase } from '../../src/main/database/sqlite-database';
import { ActivityMonitorService } from '../../src/main/monitoring/activity-monitor-service';
import { parseSidecarEventLine } from '../../src/main/monitoring/protocol';
import {
  PetStateManager,
  derivePetMoodFromMonitoring,
} from '../../src/main/pet/pet-state-manager';

function createFakeSidecarProcess() {
  const proc = new EventEmitter() as EventEmitter & {
    stdin: PassThrough;
    stdout: PassThrough;
    stderr: PassThrough;
    killed: boolean;
    kill: ReturnType<typeof vi.fn>;
  };
  proc.stdin = new PassThrough();
  proc.stdout = new PassThrough();
  proc.stderr = new PassThrough();
  proc.killed = false;
  proc.kill = vi.fn(() => {
    proc.killed = true;
  });
  return proc;
}

describe('Sidecar Protocol Validation', () => {
  it('accepts valid protocol v1 events and safely rejects malformed lines', () => {
    const valid = parseSidecarEventLine(
      JSON.stringify({
        protocol_version: 1,
        event_id: 'evt-1',
        type: 'foreground_changed',
        timestamp: '2026-12-09T09:00:00.000Z',
        payload: {
          process_id: 123,
          executable: 'Code.exe',
          application_id: 'code',
        },
      })
    );
    expect(valid.ok).toBe(true);

    expect(parseSidecarEventLine('not json').ok).toBe(false);
    expect(
      parseSidecarEventLine(
        JSON.stringify({
          protocol_version: 2,
          event_id: 'evt-2',
          type: 'monitor_started',
          timestamp: '2026-12-09T09:00:00.000Z',
          payload: {},
        })
      ).ok
    ).toBe(false);
    expect(
      parseSidecarEventLine(
        JSON.stringify({
          protocol_version: 1,
          event_id: 'evt-3',
          type: 'foreground_changed',
          timestamp: 'invalid-date',
          payload: { process_id: 1, executable: 'Code.exe', application_id: 'code' },
        })
      ).ok
    ).toBe(false);
  });
});

describe('ActivityMonitorService Lifecycle & PetStateManager', () => {
  it('spawns sidecar, handles chunked stdout events, pause/resume, and graceful shutdown', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'companion-svc-'));
    const fakeBin = join(dir, 'companion-activity-monitor.exe');
    writeFileSync(fakeBin, 'stub');

    const db = new CompanionSqliteDatabase(':memory:');
    await db.initialize();

    const petStateManager = new PetStateManager();
    const fakeProc = createFakeSidecarProcess();
    const writtenCommands: string[] = [];
    fakeProc.stdin.on('data', (chunk: Buffer) => {
      writtenCommands.push(chunk.toString('utf8'));
    });

    const service = new ActivityMonitorService({
      db,
      petStateManager,
      sidecarBinaryPath: fakeBin,
      spawnSidecar: vi.fn(() => fakeProc as never),
      now: () => new Date('2026-12-09T09:10:00.000Z'),
    });

    await service.start();
    expect(service.getMonitoringStatus()).toBe('starting');

    // Emit partial chunks across stdout lines + one malformed line
    const startedLine = JSON.stringify({
      protocol_version: 1,
      event_id: 'evt-start',
      type: 'monitor_started',
      timestamp: '2026-12-09T09:00:00.000Z',
      payload: {},
    });
    const fgLine = JSON.stringify({
      protocol_version: 1,
      event_id: 'evt-fg-1',
      type: 'foreground_changed',
      timestamp: '2026-12-09T09:00:05.000Z',
      payload: { process_id: 400, executable: 'Code.exe', application_id: 'code' },
    });

    fakeProc.stdout.write(`${startedLine}\n{malformed\n${fgLine.slice(0, 20)}`);
    fakeProc.stdout.write(`${fgLine.slice(20)}\n`);

    await new Promise((r) => setTimeout(r, 20));

    expect(service.getMonitoringStatus()).toBe('active');
    expect(petStateManager.getMood()).toBe('curious');

    const data = service.getDashboardData();
    expect(data.currentApplication?.displayName).toBe('Visual Studio Code');
    expect(data.applications[0]?.executableName).toBe('Code.exe');

    // Pause & resume
    const pausedData = service.pause();
    expect(pausedData.monitoringStatus).toBe('paused');
    expect(pausedData.petMood).toBe('resting');
    expect(writtenCommands.join('')).toContain('"command":"pause"');

    const resumedData = service.resume();
    expect(resumedData.monitoringStatus).toBe('active');
    expect(resumedData.petMood).toBe('happy');
    expect(writtenCommands.join('')).toContain('"command":"resume"');

    // Shutdown is idempotent
    service.shutdown();
    service.shutdown();
    expect(writtenCommands.join('')).toContain('"command":"shutdown"');

    rmSync(dir, { recursive: true, force: true });
  });

  it('derives appropriate neutral pet states from monitoring status', () => {
    expect(
      derivePetMoodFromMonitoring({
        monitoringStatus: 'error',
        trackingEnabled: true,
        isUserIdle: false,
        isWorkstationLocked: false,
      })
    ).toBe('concerned');

    expect(
      derivePetMoodFromMonitoring({
        monitoringStatus: 'active',
        trackingEnabled: true,
        isUserIdle: true,
        isWorkstationLocked: false,
      })
    ).toBe('sleeping');

    expect(
      derivePetMoodFromMonitoring({
        monitoringStatus: 'paused',
        trackingEnabled: false,
        isUserIdle: false,
        isWorkstationLocked: false,
      })
    ).toBe('resting');

    expect(
      derivePetMoodFromMonitoring({
        monitoringStatus: 'active',
        trackingEnabled: true,
        isUserIdle: false,
        isWorkstationLocked: false,
        hasRecentWakeUp: true,
      })
    ).toBe('happy');
  });
});
