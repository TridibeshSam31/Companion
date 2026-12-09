export function getSystemTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/**
 * Formats a Date into local YYYY-MM-DD using the local calendar (never UTC slice).
 */
export function formatLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDateKey(dateKey: string): {
  year: number;
  month: number;
  day: number;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) {
    throw new Error(`Invalid local date string: ${dateKey}`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

export function shiftLocalDateKey(dateKey: string, deltaDays: number): string {
  const { year, month, day } = parseLocalDateKey(dateKey);
  const shifted = new Date(year, month - 1, day + deltaDays, 12, 0, 0, 0);
  return formatLocalDateKey(shifted);
}

/**
 * Returns DST-safe [startMs, endMs, startIso, endIso] for a local calendar date.
 * Using local Date constructors automatically adapts across 23h/25h DST transitions.
 */
export function getLocalDayBounds(dateKey: string): {
  startMs: number;
  endMs: number;
  startIso: string;
  endIso: string;
} {
  const { year, month, day } = parseLocalDateKey(dateKey);
  const start = new Date(year, month - 1, day, 0, 0, 0, 0);
  const nextMidnight = new Date(year, month - 1, day + 1, 0, 0, 0, 0);
  return {
    startMs: start.getTime(),
    endMs: nextMidnight.getTime(),
    startIso: start.toISOString(),
    endIso: nextMidnight.toISOString(),
  };
}

/**
 * Returns the Monday-Sunday local week [weekStartDate, weekEndDate] containing `dateKey`.
 */
export function getLocalWeekRange(dateKey: string): {
  weekStartDate: string;
  weekEndDate: string;
  dates: string[];
} {
  const { year, month, day } = parseLocalDateKey(dateKey);
  const anchor = new Date(year, month - 1, day, 12, 0, 0, 0);
  const jsDay = anchor.getDay(); // 0=Sun..6=Sat
  const offsetFromMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const weekStartDate = shiftLocalDateKey(dateKey, offsetFromMonday);
  const dates: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    dates.push(shiftLocalDateKey(weekStartDate, i));
  }
  return {
    weekStartDate,
    weekEndDate: dates[6]!,
    dates,
  };
}

/**
 * Computes clipped overlap seconds of an interval against [windowStartMs, windowEndMs].
 */
export function clipIntervalSeconds(
  startedAtIso: string,
  endedAtIso: string | null,
  storedDurationSeconds: number,
  windowStartMs: number,
  windowEndMs: number,
  nowMs: number
): number {
  const startMs = Date.parse(startedAtIso);
  if (!Number.isFinite(startMs)) {
    return 0;
  }

  let endMs: number;
  if (endedAtIso) {
    const parsedEnd = Date.parse(endedAtIso);
    endMs = Number.isFinite(parsedEnd)
      ? Math.max(startMs, parsedEnd)
      : startMs + Math.max(0, storedDurationSeconds) * 1000;
  } else {
    endMs = Math.max(startMs + Math.max(0, storedDurationSeconds) * 1000, nowMs);
  }

  const clippedStart = Math.max(startMs, windowStartMs);
  const clippedEnd = Math.min(endMs, windowEndMs);
  if (clippedEnd <= clippedStart) {
    return 0;
  }
  return Math.max(0, Math.round((clippedEnd - clippedStart) / 1000));
}

export type TimeBlock = 'morning' | 'afternoon' | 'evening' | 'night';

export function getTimeBlockForTimestamp(iso: string): TimeBlock {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'afternoon';
  }
  const hour = date.getHours();
  if (hour >= 6 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  if (hour >= 18 && hour < 23) return 'evening';
  return 'night';
}

export function secondsToRoundedMinutes(seconds: number): number {
  return Math.max(0, Math.round(seconds / 60));
}
