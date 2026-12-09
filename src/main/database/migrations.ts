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
          'domain_changed',
          'idle_threshold',
          'workstation_locked',
          'system_suspend',
          'tracking_paused',
          'browser_focus_lost',
          'browser_disconnected',
          'domain_excluded',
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
  {
    version: 2,
    name: 'phase2_browser_classification_goals',
    statements: [
      `ALTER TABLE user_settings ADD COLUMN browser_tracking_enabled INTEGER NOT NULL DEFAULT 1;`,
      `CREATE TABLE IF NOT EXISTS browser_sessions (
        id TEXT PRIMARY KEY,
        browser_name TEXT NOT NULL,
        domain TEXT NOT NULL,
        parent_activity_session_id TEXT NOT NULL,
        started_at TEXT NOT NULL,
        ended_at TEXT,
        duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
        end_reason TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (parent_activity_session_id) REFERENCES activity_sessions(id) ON DELETE CASCADE
      );`,
      `CREATE INDEX IF NOT EXISTS idx_browser_sessions_parent ON browser_sessions(parent_activity_session_id);`,
      `CREATE INDEX IF NOT EXISTS idx_browser_sessions_domain ON browser_sessions(domain);`,
      `CREATE INDEX IF NOT EXISTS idx_browser_sessions_started ON browser_sessions(started_at);`,
      `CREATE TABLE IF NOT EXISTS domain_rules (
        id TEXT PRIMARY KEY,
        domain_pattern TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        category TEXT NOT NULL CHECK (category IN ('productive', 'learning', 'communication', 'entertainment', 'neutral', 'unknown')),
        is_enabled INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,
      `CREATE INDEX IF NOT EXISTS idx_domain_rules_pattern ON domain_rules(domain_pattern);`,
      `CREATE TABLE IF NOT EXISTS browser_connections (
        id TEXT PRIMARY KEY,
        browser_name TEXT NOT NULL,
        connection_status TEXT NOT NULL,
        connected_at TEXT NOT NULL,
        disconnected_at TEXT
      );`,
      `CREATE TABLE IF NOT EXISTS activity_classifications (
        id TEXT PRIMARY KEY,
        target_type TEXT NOT NULL CHECK (target_type IN ('domain', 'application')),
        target_identifier TEXT NOT NULL,
        category TEXT NOT NULL CHECK (category IN ('productive', 'learning', 'communication', 'entertainment', 'neutral', 'unknown')),
        confidence REAL NOT NULL DEFAULT 1.0,
        classification_source TEXT NOT NULL CHECK (classification_source IN ('user_override', 'user_rule', 'default_rule', 'unknown')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(target_type, target_identifier)
      );`,
      `CREATE INDEX IF NOT EXISTS idx_classifications_target ON activity_classifications(target_type, target_identifier);`,
      `CREATE TABLE IF NOT EXISTS goals (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        target_minutes INTEGER NOT NULL CHECK (target_minutes >= 5),
        completed INTEGER NOT NULL DEFAULT 0,
        category TEXT NOT NULL CHECK (category IN ('productive', 'learning', 'communication', 'entertainment', 'neutral', 'unknown')),
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS goal_mappings (
        id TEXT PRIMARY KEY,
        goal_id TEXT NOT NULL,
        target_type TEXT NOT NULL CHECK (target_type IN ('application', 'domain')),
        target_identifier TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE CASCADE,
        UNIQUE(target_type, target_identifier)
      );`,
      `CREATE INDEX IF NOT EXISTS idx_goal_mappings_goal ON goal_mappings(goal_id);`,
    ],
  },
] as const;
