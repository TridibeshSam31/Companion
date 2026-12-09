import type { BrowserEvent } from '@shared/browser-protocol';
import type { SessionEndReason } from '@shared/types';
import { CompanionSqliteDatabase } from '../database/sqlite-database';
import type { SessionEngine } from './session-engine';

const BROWSER_APP_IDS = new Set([
  'chrome',
  'msedge',
  'brave',
  'opera',
  'vivaldi',
  'arc',
]);

export function isBrowserApplicationId(applicationId: string): boolean {
  return BROWSER_APP_IDS.has(applicationId.trim().toLowerCase());
}

interface OpenBrowserDomainState {
  sessionId: string;
  browserName: string;
  domain: string;
  parentActivitySessionId: string;
  startedAtIso: string;
  startedAtUtcMs: number;
}

let browserSeq = 1;
function nextBrowserId(prefix: string): string {
  browserSeq += 1;
  return `${prefix}-${Date.now()}-${browserSeq}`;
}

export class BrowserSessionEngine {
  private readonly db: CompanionSqliteDatabase;
  private readonly sessionEngine: SessionEngine;
  private openDomain: OpenBrowserDomainState | null = null;
  private browserFocused = true;
  private browserIdle = false;
  private browserPaused = false;
  private lastEventTimeMs = 0;

  constructor(db: CompanionSqliteDatabase, sessionEngine: SessionEngine) {
    this.db = db;
    this.sessionEngine = sessionEngine;
  }

  public getOpenDomain(): Readonly<OpenBrowserDomainState> | null {
    return this.openDomain;
  }

  public isBrowserFocused(): boolean {
    return this.browserFocused;
  }

  public isBrowserPaused(): boolean {
    return this.browserPaused;
  }

  private closeOpenDomainInternal(
    endedAtIso: string,
    endReason: SessionEndReason
  ): void {
    if (!this.openDomain) {
      return;
    }
    const current = this.openDomain;
    const endMs = Date.parse(endedAtIso);
    const safeEndIso =
      Number.isFinite(endMs) && endMs >= current.startedAtUtcMs
        ? endedAtIso
        : current.startedAtIso;
    const safeEndMs = Date.parse(safeEndIso);
    const durationSeconds = Math.max(
      0,
      Math.round((safeEndMs - current.startedAtUtcMs) / 1000)
    );

    this.db.closeBrowserSession(
      current.sessionId,
      safeEndIso,
      durationSeconds,
      endReason
    );
    this.openDomain = null;
  }

  public closeActiveDomainForParentEvent(
    endedAtIso: string,
    endReason: SessionEndReason
  ): void {
    if (!this.openDomain) {
      return;
    }
    this.db.transaction(() => {
      this.closeOpenDomainInternal(endedAtIso, endReason);
    });
  }

  public processEvent(event: BrowserEvent): boolean {
    const settings = this.db.getUserSettings();
    const eventTimeMs = Date.parse(event.timestamp);
    let mutated = false;

    this.db.transaction(() => {
      const inserted = this.db.recordEvent(
        nextBrowserId('bevt'),
        event.event_id,
        event.type,
        event.timestamp,
        JSON.stringify(event.payload)
      );
      if (!inserted) {
        mutated = false;
        return;
      }

      if (this.lastEventTimeMs > 0 && eventTimeMs < this.lastEventTimeMs) {
        mutated = false;
        return;
      }
      this.lastEventTimeMs = eventTimeMs;

      switch (event.type) {
        case 'browser_connected': {
          this.db.recordBrowserConnected(event.payload.browser, event.timestamp);
          mutated = true;
          break;
        }

        case 'browser_disconnected': {
          this.db.recordBrowserDisconnected(event.payload.browser, event.timestamp);
          this.closeOpenDomainInternal(event.timestamp, 'browser_disconnected');
          mutated = true;
          break;
        }

        case 'browser_focus_lost': {
          this.browserFocused = false;
          this.closeOpenDomainInternal(event.timestamp, 'browser_focus_lost');
          mutated = true;
          break;
        }

        case 'browser_focus_gained': {
          this.browserFocused = true;
          mutated = true;
          break;
        }

        case 'browser_idle_started': {
          this.browserIdle = true;
          this.closeOpenDomainInternal(event.timestamp, 'idle_threshold');
          mutated = true;
          break;
        }

        case 'browser_idle_ended': {
          this.browserIdle = false;
          mutated = true;
          break;
        }

        case 'browser_tracking_paused': {
          this.browserPaused = true;
          this.closeOpenDomainInternal(event.timestamp, 'tracking_paused');
          mutated = true;
          break;
        }

        case 'browser_tracking_resumed': {
          this.browserPaused = false;
          mutated = true;
          break;
        }

        case 'browser_error': {
          mutated = true;
          break;
        }

        case 'browser_domain_changed': {
          if (
            !settings.trackingEnabled ||
            !settings.browserTrackingEnabled ||
            this.sessionEngine.isPaused() ||
            this.sessionEngine.isLocked() ||
            this.sessionEngine.isSuspended() ||
            this.browserPaused ||
            this.browserIdle ||
            !event.payload.window_focused ||
            !event.payload.tab_active
          ) {
            mutated = false;
            return;
          }

          // Parent-child guarantee: browser domain interval MUST attach to an active browser app session.
          const parentInterval = this.sessionEngine.getOpenInterval();
          if (
            !parentInterval ||
            parentInterval.sessionType !== 'active' ||
            !isBrowserApplicationId(parentInterval.applicationId)
          ) {
            mutated = false;
            return;
          }

          const domain = event.payload.domain;
          if (this.db.isDomainExcluded(domain)) {
            this.closeOpenDomainInternal(event.timestamp, 'domain_excluded');
            mutated = true;
            return;
          }

          if (
            this.openDomain &&
            this.openDomain.domain === domain &&
            this.openDomain.parentActivitySessionId === parentInterval.sessionId
          ) {
            mutated = false;
            return;
          }

          this.closeOpenDomainInternal(event.timestamp, 'domain_changed');

          // Ensure child domain start time never precedes parent browser session start time.
          const startIso =
            eventTimeMs >= parentInterval.startedAtUtcMs
              ? event.timestamp
              : parentInterval.startedAtIso;
          const startMs = Math.max(eventTimeMs, parentInterval.startedAtUtcMs);
          const sessionId = nextBrowserId('bsess');

          this.db.insertBrowserSession({
            id: sessionId,
            browserName: event.payload.browser,
            domain,
            parentActivitySessionId: parentInterval.sessionId,
            startedAt: startIso,
            endedAt: null,
            durationSeconds: 0,
            endReason: null,
            createdAt: startIso,
          });

          this.openDomain = {
            sessionId,
            browserName: event.payload.browser,
            domain,
            parentActivitySessionId: parentInterval.sessionId,
            startedAtIso: startIso,
            startedAtUtcMs: startMs,
          };
          mutated = true;
          break;
        }
      }
    });

    return mutated;
  }

  public shutdown(atIso: string): void {
    this.db.transaction(() => {
      this.closeOpenDomainInternal(atIso, 'application_shutdown');
    });
  }
}
