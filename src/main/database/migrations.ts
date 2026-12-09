export interface Migration {
  version: number;
  name: string;
  statements: readonly string[];
}

export const DATABASE_MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: 'initial_phase1_schema',
    statements: [
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS applications (
        id TEXT PRIMARY KEY,
        executable_name TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS activity_sessions (
        id TEXT PRIMARY KEY,
        application_id TEXT NOT NULL,
        application_name TEXT NOT NULL,
        process_id INTEGER,
        started_at TEXT NOT NULL,
        ended_at TEXT,
        duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
        session_type TEXT NOT NULL CHECK (session_type IN ('active', 'idle', 'locked', 'unknown')),
        end_reason TEXT CHECK (end_reason IS NULL OR end_reason IN (
          'application_changed',
          'idle_threshold',
          'workstation_locked',
          'system_suspend',
          'tracking_paused',
          'application_shutdown',
          'recovery',
          'unknown'
        )),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,
      `CREATE INDEX IF NOT EXISTS idx_sessions_started_at ON activity_sessions(started_at);`,
      `CREATE INDEX IF NOT EXISTS idx_sessions_ended_at ON activity_sessions(ended_at);`,
      `CREATE INDEX IF NOT EXISTS idx_sessions_app_id ON activity_sessions(application_id);`,
      `CREATE INDEX IF NOT EXISTS idx_sessions_type ON activity_sessions(session_type);`,
      `CREATE TABLE IF NOT EXISTS activity_events (
        id TEXT PRIMARY KEY,
        event_id TEXT NOT NULL UNIQUE,
        event_type TEXT NOT NULL,
        occurred_at TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );`,
      `CREATE INDEX IF NOT EXISTS idx_events_occurred_at ON activity_events(occurred_at);`,
      `CREATE TABLE IF NOT EXISTS user_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        tracking_enabled INTEGER NOT NULL DEFAULT 1,
        idle_threshold_seconds INTEGER NOT NULL DEFAULT 60,
        polling_interval_ms INTEGER NOT NULL DEFAULT 1000,
        pet_visible INTEGER NOT NULL DEFAULT 1,
        pet_x INTEGER,
        pet_y INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,
    ],
  },
] as const;
