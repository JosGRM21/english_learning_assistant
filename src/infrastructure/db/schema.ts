export const SQLITE_SCHEMA = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS learner_profile (
    id TEXT PRIMARY KEY DEFAULT 'user_local',
    current_cefr TEXT NOT NULL DEFAULT 'B1' CHECK(current_cefr IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
    target_cefr TEXT NOT NULL DEFAULT 'C1' CHECK(target_cefr IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
    daily_budget_minutes INTEGER NOT NULL DEFAULT 60,
    weekend_budget_minutes INTEGER NOT NULL DEFAULT 60,
    minimum_viable_minutes INTEGER NOT NULL DEFAULT 15,
    accent_preference TEXT NOT NULL DEFAULT 'US' CHECK(accent_preference IN ('US', 'UK')),
    immersion_definitions_enabled INTEGER NOT NULL DEFAULT 0 CHECK(immersion_definitions_enabled IN (0, 1)),
    learning_focus TEXT NOT NULL DEFAULT 'GENERAL',
    srs_new_cards_cap INTEGER NOT NULL DEFAULT 12,
    srs_daily_review_cap INTEGER NOT NULL DEFAULT 60,
    onboarding_completed INTEGER NOT NULL DEFAULT 0 CHECK(onboarding_completed IN (0, 1)),
    updated_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

INSERT OR IGNORE INTO learner_profile (id) VALUES ('user_local');

CREATE TABLE IF NOT EXISTS capture_inbox (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'user_local',
    raw_expression TEXT NOT NULL,
    source_sentence TEXT,
    source_origin TEXT NOT NULL DEFAULT 'EXTERNAL' CHECK(source_origin IN ('EXTERNAL', 'WRITING', 'SPEAKING', 'MANUAL')),
    source_label TEXT,
    user_note TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'PROCESSED', 'DISCARDED')),
    linked_vocab_id TEXT,
    created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
    processed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_inbox_status ON capture_inbox(user_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS vocab_items (
    id TEXT PRIMARY KEY,
    word TEXT NOT NULL,
    part_of_speech TEXT NOT NULL CHECK(part_of_speech IN ('NOUN', 'VERB', 'ADJECTIVE', 'ADVERB', 'PREPOSITION', 'CONJUNCTION', 'ARTICLE_DETERMINER', 'PRONOUN', 'INTERJECTION', 'CHUNK')),
    definition_en TEXT NOT NULL,
    translation_es TEXT NOT NULL,
    ipa_general_american TEXT NOT NULL DEFAULT '',
    ipa_received_pronunciation TEXT,
    cefr_level TEXT NOT NULL DEFAULT 'B1' CHECK(cefr_level IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
    mastery_status TEXT NOT NULL DEFAULT 'LEARNING' CHECK(mastery_status IN ('LEARNING', 'RECEPTIVE_MASTERY', 'PRODUCTIVE_MASTERY')),
    is_irregular_verb INTEGER NOT NULL DEFAULT 0 CHECK(is_irregular_verb IN (0, 1)),
    irregular_forms_json TEXT,
    is_separable_phrasal INTEGER CHECK(is_separable_phrasal IN (0, 1)),
    is_false_friend INTEGER NOT NULL DEFAULT 0 CHECK(is_false_friend IN (0, 1)),
    practical_note_es TEXT,
    collocations_json TEXT NOT NULL DEFAULT '[]',
    grammar_pattern TEXT,
    personal_mnemonic TEXT,
    source_origin TEXT NOT NULL DEFAULT 'MANUAL',
    created_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

CREATE INDEX IF NOT EXISTS idx_vocab_word_nocase ON vocab_items(word COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_vocab_status ON vocab_items(mastery_status, cefr_level);

CREATE TABLE IF NOT EXISTS vocab_context_examples (
    id TEXT PRIMARY KEY,
    vocab_id TEXT NOT NULL,
    sentence_en TEXT NOT NULL,
    sentence_es TEXT NOT NULL,
    cloze_target TEXT NOT NULL,
    cefr_level TEXT NOT NULL DEFAULT 'B1' CHECK(cefr_level IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
    created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
    FOREIGN KEY (vocab_id) REFERENCES vocab_items(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_context_vocab ON vocab_context_examples(vocab_id);

CREATE TABLE IF NOT EXISTS srs_cards (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'user_local',
    target_type TEXT NOT NULL DEFAULT 'VOCAB' CHECK(target_type IN ('VOCAB')),
    target_id TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'NEW' CHECK(state IN ('NEW', 'LEARNING', 'REVIEW', 'RELEARNING')),
    stability REAL NOT NULL DEFAULT 0.0,
    difficulty REAL NOT NULL DEFAULT 5.0,
    reps INTEGER NOT NULL DEFAULT 0,
    lapses INTEGER NOT NULL DEFAULT 0,
    consecutive_lapses INTEGER NOT NULL DEFAULT 0,
    is_leech INTEGER NOT NULL DEFAULT 0 CHECK(is_leech IN (0, 1)),
    last_reviewed_at TEXT,
    scheduled_for TEXT NOT NULL DEFAULT (DATETIME('now')),
    created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
    preferred_modality TEXT NOT NULL DEFAULT 'AUTO' CHECK(preferred_modality IN ('AUTO', 'CONTEXT', 'CLOZE', 'AUDIO_FIRST')),
    visual_ok INTEGER NOT NULL DEFAULT 0 CHECK(visual_ok IN (0, 1)),
    audio_ok INTEGER NOT NULL DEFAULT 0 CHECK(audio_ok IN (0, 1)),
    production_ok INTEGER NOT NULL DEFAULT 0 CHECK(production_ok IN (0, 1)),
    is_suspended INTEGER NOT NULL DEFAULT 0 CHECK(is_suspended IN (0, 1))
);

CREATE INDEX IF NOT EXISTS idx_srs_user_due ON srs_cards(user_id, scheduled_for, state);
CREATE UNIQUE INDEX IF NOT EXISTS idx_srs_target_unique ON srs_cards(target_type, target_id);

CREATE TABLE IF NOT EXISTS review_logs (
    id TEXT PRIMARY KEY,
    card_id TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK(rating IN (1, 2, 3, 4)),
    state_before TEXT NOT NULL,
    stability_before REAL NOT NULL,
    difficulty_before REAL NOT NULL,
    new_stability REAL NOT NULL,
    new_difficulty REAL NOT NULL,
    elapsed_ms INTEGER NOT NULL DEFAULT 0,
    modality_used TEXT NOT NULL DEFAULT 'CONTEXT',
    is_intraday_requeue INTEGER NOT NULL DEFAULT 0 CHECK(is_intraday_requeue IN (0, 1)),
    reviewed_at TEXT NOT NULL DEFAULT (DATETIME('now')),
    FOREIGN KEY (card_id) REFERENCES srs_cards(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_review_card ON review_logs(card_id);
CREATE INDEX IF NOT EXISTS idx_review_time ON review_logs(reviewed_at DESC);

CREATE TABLE IF NOT EXISTS error_patterns (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'user_local',
    pattern_key TEXT NOT NULL,
    category_code TEXT NOT NULL,
    title_es TEXT NOT NULL,
    is_l1_spanish_transfer INTEGER NOT NULL DEFAULT 0 CHECK(is_l1_spanish_transfer IN (0, 1)),
    severity TEXT NOT NULL DEFAULT 'MEDIUM' CHECK(severity IN ('LOW', 'MEDIUM', 'HIGH')),
    stage INTEGER NOT NULL DEFAULT 1 CHECK(stage IN (1, 2, 3)),
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'PROBATION', 'MASTERED', 'PAUSED')),
    practice_step INTEGER NOT NULL DEFAULT 0,
    relapse_count INTEGER NOT NULL DEFAULT 0,
    spontaneous_clean_uses INTEGER NOT NULL DEFAULT 0,
    last_practiced_at TEXT,
    scheduled_for TEXT NOT NULL DEFAULT (DATETIME('now')),
    created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
    updated_at TEXT NOT NULL DEFAULT (DATETIME('now')),
    UNIQUE(user_id, pattern_key)
);

CREATE INDEX IF NOT EXISTS idx_err_pat_due ON error_patterns(user_id, status, scheduled_for);
CREATE INDEX IF NOT EXISTS idx_err_pat_relapse ON error_patterns(user_id, status, relapse_count DESC);

CREATE TABLE IF NOT EXISTS error_evidences (
    id TEXT PRIMARY KEY,
    pattern_id TEXT NOT NULL,
    source_type TEXT NOT NULL CHECK(source_type IN ('WRITING_CORRECTION', 'WRITING_RECAST', 'WRITING_PROBATION_CLEAN', 'WRITING_PROBATION_RELAPSE', 'SPEAKING_BLOCK', 'MANUAL')),
    source_submission_id TEXT,
    original_sentence_en TEXT NOT NULL,
    corrected_sentence_en TEXT NOT NULL,
    explanation_es TEXT,
    occurred_at TEXT NOT NULL DEFAULT (DATETIME('now')),
    FOREIGN KEY (pattern_id) REFERENCES error_patterns(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS error_pattern_packs (
    pattern_id TEXT PRIMARY KEY,
    contrastive_rule_es TEXT NOT NULL,
    anchor_examples_json TEXT NOT NULL,
    contrast_drills_json TEXT NOT NULL,
    variable_cloze_drills_json TEXT NOT NULL,
    model_used TEXT,
    generated_at TEXT NOT NULL DEFAULT (DATETIME('now')),
    FOREIGN KEY (pattern_id) REFERENCES error_patterns(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS error_drill_logs (
    id TEXT PRIMARY KEY,
    pattern_id TEXT NOT NULL,
    stage_at_attempt INTEGER NOT NULL,
    drill_type TEXT NOT NULL CHECK(drill_type IN ('UNDERSTAND', 'CONTRAST', 'CLOZE')),
    is_correct INTEGER NOT NULL CHECK(is_correct IN (0, 1)),
    was_minor_typo INTEGER NOT NULL DEFAULT 0 CHECK(was_minor_typo IN (0, 1)),
    elapsed_ms INTEGER NOT NULL DEFAULT 0,
    practiced_at TEXT NOT NULL DEFAULT (DATETIME('now')),
    FOREIGN KEY (pattern_id) REFERENCES error_patterns(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS writing_submissions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'user_local',
    submission_mode TEXT NOT NULL DEFAULT 'QUICK' CHECK(submission_mode IN ('QUICK', 'GUIDED')),
    style_mode TEXT NOT NULL DEFAULT 'NATURAL' CHECK(style_mode IN ('NATURAL', 'FORMAL')),
    topic_format TEXT NOT NULL DEFAULT 'FREE' CHECK(topic_format IN ('EXTERNAL_REACTION', 'OPINION_STORY', 'REAL_MESSAGE', 'FREE')),
    prompt_title TEXT,
    user_text TEXT NOT NULL,
    word_count INTEGER NOT NULL,
    target_cefr TEXT NOT NULL DEFAULT 'B1',
    status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT', 'PHASE_1_HINTS', 'EVALUATED', 'ERROR')),
    duration_seconds INTEGER,
    submitted_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

CREATE INDEX IF NOT EXISTS idx_sub_user_date ON writing_submissions(user_id, submitted_at DESC);

CREATE TABLE IF NOT EXISTS writing_draft_revisions (
    id TEXT PRIMARY KEY,
    submission_id TEXT NOT NULL,
    revision_number INTEGER NOT NULL DEFAULT 1,
    draft_text TEXT NOT NULL,
    ai_hints_json TEXT,
    resolved_hints_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
    FOREIGN KEY (submission_id) REFERENCES writing_submissions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS writing_evaluations (
    id TEXT PRIMARY KEY,
    submission_id TEXT NOT NULL UNIQUE,
    model_used TEXT NOT NULL,
    clean_structural_version TEXT NOT NULL DEFAULT '',
    native_natural_version TEXT NOT NULL DEFAULT '',
    natural_contrasts_json TEXT NOT NULL DEFAULT '[]',
    qualitative_notes_json TEXT NOT NULL DEFAULT '{}',
    next_focus_es TEXT NOT NULL DEFAULT '',
    overall_feedback_es TEXT NOT NULL,
    achievements_es_json TEXT NOT NULL DEFAULT '[]',
    corrections_json TEXT NOT NULL DEFAULT '[]',
    probation_checks_json TEXT NOT NULL DEFAULT '[]',
    resolved_hint_ids_json TEXT NOT NULL DEFAULT '[]',
    lexical_variety_score REAL NOT NULL DEFAULT 0.0,
    self_repair_rate REAL,
    errors_per_100_words REAL NOT NULL DEFAULT 0.0,
    evaluated_at TEXT NOT NULL DEFAULT (DATETIME('now')),
    FOREIGN KEY (submission_id) REFERENCES writing_submissions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS study_activity_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'user_local',
    activity_date TEXT NOT NULL,
    plan_task_id TEXT,
    module TEXT NOT NULL CHECK(module IN ('REVIEW', 'ERRORS', 'WRITING', 'ORAL')),
    duration_minutes INTEGER NOT NULL DEFAULT 0,
    is_minimum_viable_day INTEGER NOT NULL DEFAULT 0 CHECK(is_minimum_viable_day IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_date ON study_activity_logs(user_id, activity_date DESC);

CREATE TABLE IF NOT EXISTS user_streaks (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'user_local' UNIQUE,
    current_streak INTEGER NOT NULL DEFAULT 0,
    longest_streak INTEGER NOT NULL DEFAULT 0,
    last_activity_date TEXT,
    available_freezes INTEGER NOT NULL DEFAULT 1,
    is_in_grace_period INTEGER NOT NULL DEFAULT 0 CHECK(is_in_grace_period IN (0, 1)),
    updated_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

INSERT OR IGNORE INTO user_streaks (id, user_id, current_streak, longest_streak, available_freezes)
VALUES ('streak_local', 'user_local', 0, 0, 1);

CREATE TABLE IF NOT EXISTS notification_settings (
    user_id TEXT PRIMARY KEY DEFAULT 'user_local',
    enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0, 1)),
    reminder_time TEXT NOT NULL DEFAULT '20:00',
    evening_nudge_enabled INTEGER NOT NULL DEFAULT 1 CHECK(evening_nudge_enabled IN (0, 1)),
    evening_nudge_time TEXT NOT NULL DEFAULT '21:15',
    quiet_hours_start TEXT NOT NULL DEFAULT '23:00',
    quiet_hours_end TEXT NOT NULL DEFAULT '08:00',
    minimize_to_tray INTEGER NOT NULL DEFAULT 1 CHECK(minimize_to_tray IN (0, 1)),
    updated_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

INSERT OR IGNORE INTO notification_settings (user_id) VALUES ('user_local');

CREATE TABLE IF NOT EXISTS notification_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'user_local',
    notification_type TEXT NOT NULL CHECK(notification_type IN ('DAILY_PLAN_REMINDER', 'EVENING_MINIMUM_NUDGE', 'TEST')),
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    sent_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

CREATE TABLE IF NOT EXISTS study_plan_daily_logs (
    date TEXT NOT NULL,
    task_id TEXT NOT NULL,
    completed_at TEXT NOT NULL DEFAULT (DATETIME('now')),
    PRIMARY KEY (date, task_id)
);

PRAGMA user_version = 12;
`;
