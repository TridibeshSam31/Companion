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
  {
    version: 3,
    name: 'phase3_daily_weekly_reports_ai_settings',
    statements: [
      `ALTER TABLE user_settings ADD COLUMN review_time_local TEXT NOT NULL DEFAULT '22:00';`,
      `ALTER TABLE user_settings ADD COLUMN last_dismissed_review_date TEXT;`,
      `CREATE TABLE IF NOT EXISTS daily_reports (
        id TEXT PRIMARY KEY,
        report_date TEXT NOT NULL UNIQUE,
        timezone TEXT NOT NULL,
        generation_status TEXT NOT NULL CHECK (generation_status IN ('pending', 'deterministic_only', 'ai_enriched', 'ai_failed')),
        generated_at TEXT NOT NULL,
        active_minutes INTEGER NOT NULL DEFAULT 0 CHECK (active_minutes >= 0),
        idle_minutes INTEGER NOT NULL DEFAULT 0 CHECK (idle_minutes >= 0),
        locked_minutes INTEGER NOT NULL DEFAULT 0 CHECK (locked_minutes >= 0),
        productive_minutes INTEGER NOT NULL DEFAULT 0 CHECK (productive_minutes >= 0),
        learning_minutes INTEGER NOT NULL DEFAULT 0 CHECK (learning_minutes >= 0),
        entertainment_minutes INTEGER NOT NULL DEFAULT 0 CHECK (entertainment_minutes >= 0),
        communication_minutes INTEGER NOT NULL DEFAULT 0 CHECK (communication_minutes >= 0),
        neutral_minutes INTEGER NOT NULL DEFAULT 0 CHECK (neutral_minutes >= 0),
        unknown_minutes INTEGER NOT NULL DEFAULT 0 CHECK (unknown_minutes >= 0),
        goal_completion_summary_json TEXT NOT NULL,
        metrics_json TEXT NOT NULL,
        ai_summary TEXT,
        ai_insights_json TEXT,
        ai_provider TEXT,
        ai_model TEXT,
        ai_error TEXT,
        is_missed_recovery INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,
      `CREATE INDEX IF NOT EXISTS idx_daily_reports_date ON daily_reports(report_date);`,
      `CREATE TABLE IF NOT EXISTS weekly_reports (
        id TEXT PRIMARY KEY,
        week_start_date TEXT NOT NULL UNIQUE,
        week_end_date TEXT NOT NULL,
        timezone TEXT NOT NULL,
        metrics_json TEXT NOT NULL,
        ai_summary TEXT,
        ai_insights_json TEXT,
        generated_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,
      `CREATE INDEX IF NOT EXISTS idx_weekly_reports_start ON weekly_reports(week_start_date);`,
      `CREATE TABLE IF NOT EXISTS report_recommendations (
        id TEXT PRIMARY KEY,
        report_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        action TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'completed', 'dismissed', 'ignored')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (report_id) REFERENCES daily_reports(id) ON DELETE CASCADE
      );`,
      `CREATE INDEX IF NOT EXISTS idx_report_recs_report ON report_recommendations(report_id);`,
      `CREATE TABLE IF NOT EXISTS ai_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        provider TEXT NOT NULL DEFAULT 'none' CHECK (provider IN ('none', 'openai')),
        model TEXT NOT NULL DEFAULT 'gpt-4o-mini',
        enabled INTEGER NOT NULL DEFAULT 0,
        consent_given INTEGER NOT NULL DEFAULT 0,
        consent_updated_at TEXT,
        encrypted_api_key_b64 TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,
    ],
  },
  {
    version: 4,
    name: 'phase3_cat_notifications_voice_and_sounds',
    statements: [
      `ALTER TABLE user_settings ADD COLUMN cat_voice_enabled INTEGER NOT NULL DEFAULT 1;`,
      `ALTER TABLE user_settings ADD COLUMN sound_effects_enabled INTEGER NOT NULL DEFAULT 1;`,
      `ALTER TABLE user_settings ADD COLUMN voice_volume REAL NOT NULL DEFAULT 0.7;`,
      `ALTER TABLE user_settings ADD COLUMN sound_effects_volume REAL NOT NULL DEFAULT 0.6;`,
      `ALTER TABLE user_settings ADD COLUMN mute_all INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE user_settings ADD COLUMN notification_duration_seconds INTEGER NOT NULL DEFAULT 15;`,
      `ALTER TABLE user_settings ADD COLUMN quiet_hours_enabled INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE user_settings ADD COLUMN quiet_hours_start TEXT NOT NULL DEFAULT '23:00';`,
      `ALTER TABLE user_settings ADD COLUMN quiet_hours_end TEXT NOT NULL DEFAULT '07:00';`,
      `CREATE TABLE IF NOT EXISTS cat_notifications (
        id TEXT PRIMARY KEY,
        dedupe_key TEXT NOT NULL UNIQUE,
        type TEXT NOT NULL CHECK (type IN (
          'daily_review',
          'goal_completed',
          'milestone',
          'activity_insight',
          'tracking_paused',
          'weekly_review'
        )),
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        priority TEXT NOT NULL CHECK (priority IN ('low', 'normal', 'high')),
        created_at TEXT NOT NULL,
        expires_at TEXT,
        actions_json TEXT NOT NULL,
        voice_text TEXT,
        sound_effect TEXT NOT NULL,
        dismissed_at TEXT,
        sound_played_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_cat_notifications_created ON cat_notifications(created_at DESC);`,
    ],
  },
  {
    version: 5,
    name: 'phase3_startup_greeting_and_cooldown',
    statements: [
      `ALTER TABLE user_settings ADD COLUMN startup_greeting_enabled INTEGER NOT NULL DEFAULT 1;`,
      `ALTER TABLE user_settings ADD COLUMN greeting_cooldown_minutes INTEGER NOT NULL DEFAULT 240;`,
      `ALTER TABLE user_settings ADD COLUMN last_greeting_at TEXT;`,
      `ALTER TABLE user_settings ADD COLUMN last_app_launch_at TEXT;`,
      `CREATE TABLE IF NOT EXISTS cat_notifications_v5 (
        id TEXT PRIMARY KEY,
        dedupe_key TEXT NOT NULL UNIQUE,
        type TEXT NOT NULL CHECK (type IN (
          'startup_greeting',
          'daily_review',
          'goal_completed',
          'milestone',
          'activity_insight',
          'tracking_paused',
          'weekly_review'
        )),
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        priority TEXT NOT NULL CHECK (priority IN ('low', 'normal', 'high')),
        created_at TEXT NOT NULL,
        expires_at TEXT,
        actions_json TEXT NOT NULL,
        voice_text TEXT,
        sound_effect TEXT NOT NULL,
        dismissed_at TEXT,
        sound_played_at TEXT
      );`,
      `INSERT INTO cat_notifications_v5 SELECT id, dedupe_key, type, title, message, priority, created_at, expires_at, actions_json, voice_text, sound_effect, dismissed_at, sound_played_at FROM cat_notifications;`,
      `DROP TABLE cat_notifications;`,
      `ALTER TABLE cat_notifications_v5 RENAME TO cat_notifications;`,
      `CREATE INDEX IF NOT EXISTS idx_cat_notifications_created ON cat_notifications(created_at DESC);`,
    ],
  },
  {
    version: 6,
    name: 'phase3_cat_dialogue_and_neural_voice',
    statements: [
      `ALTER TABLE user_settings ADD COLUMN voice_id TEXT NOT NULL DEFAULT 'af_heart';`,
      `ALTER TABLE user_settings ADD COLUMN voice_speed REAL NOT NULL DEFAULT 1.0;`,
      `ALTER TABLE user_settings ADD COLUMN response_cooldown_seconds INTEGER NOT NULL DEFAULT 45;`,
      `ALTER TABLE user_settings ADD COLUMN inactivity_return_minutes INTEGER NOT NULL DEFAULT 15;`,
      `ALTER TABLE user_settings ADD COLUMN last_spoken_response_at TEXT;`,
    ],
  },
  {
    version: 7,
    name: 'phase3_explicit_return_greeting_toggle',
    statements: [
      `ALTER TABLE user_settings ADD COLUMN return_greeting_enabled INTEGER NOT NULL DEFAULT 0;`,
    ],
  },
  {
    version: 8,
    name: 'phase4_onboarding_and_crash_optin',
    statements: [
      `ALTER TABLE user_settings ADD COLUMN onboarding_completed INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE user_settings ADD COLUMN crash_reporting_opt_in INTEGER NOT NULL DEFAULT 0;`,
    ],
  },
] as const;
