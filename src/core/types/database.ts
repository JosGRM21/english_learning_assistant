import type { Generated } from 'kysely';

export interface LearnerProfileTable {
  id: string;
  current_cefr: Generated<string>;
  target_cefr: Generated<string>;
  daily_budget_minutes: Generated<number>;
  weekend_budget_minutes: Generated<number>;
  minimum_viable_minutes: Generated<number>;
  accent_preference: Generated<string>;
  immersion_definitions_enabled: Generated<number>;
  learning_focus: Generated<string>;
  srs_new_cards_cap: Generated<number>;
  srs_daily_review_cap: Generated<number>;
  onboarding_completed: Generated<number>;
  updated_at: Generated<string>;
}

export interface CaptureInboxTable {
  id: string;
  user_id: string;
  raw_expression: string;
  source_sentence: string | null;
  source_origin: string;
  source_label: string | null;
  user_note: string | null;
  status: string;
  linked_vocab_id: string | null;
  created_at: Generated<string>;
  processed_at: string | null;
}

export interface VocabItemsTable {
  id: string;
  word: string;
  part_of_speech: string;
  definition_en: string;
  translation_es: string;
  ipa_general_american: string;
  ipa_received_pronunciation: string | null;
  cefr_level: string;
  mastery_status: string;
  is_irregular_verb: number;
  irregular_forms_json: string | null;
  is_separable_phrasal: number | null;
  is_false_friend: number;
  practical_note_es: string | null;
  collocations_json: string;
  grammar_pattern: string | null;
  personal_mnemonic: string | null;
  source_origin: string;
  created_at: Generated<string>;
}

export interface VocabContextExamplesTable {
  id: string;
  vocab_id: string;
  sentence_en: string;
  sentence_es: string;
  cloze_target: string;
  cefr_level: string;
  created_at: Generated<string>;
}

export interface SrsCardsTable {
  id: string;
  user_id: string;
  target_type: string;
  target_id: string;
  state: string;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  consecutive_lapses: number;
  is_leech: number;
  last_reviewed_at: string | null;
  scheduled_for: Generated<string>;
  created_at: Generated<string>;
  preferred_modality: string;
  visual_ok: number;
  audio_ok: number;
  production_ok: number;
  is_suspended: number;
}

export interface ReviewLogsTable {
  id: string;
  card_id: string;
  rating: number;
  state_before: string;
  stability_before: number;
  difficulty_before: number;
  new_stability: number;
  new_difficulty: number;
  elapsed_ms: number;
  modality_used: string;
  is_intraday_requeue: number;
  reviewed_at: Generated<string>;
}

export interface ErrorPatternsTable {
  id: string;
  user_id: string;
  pattern_key: string;
  category_code: string;
  title_es: string;
  is_l1_spanish_transfer: number;
  severity: string;
  stage: number;
  status: string;
  practice_step: number;
  relapse_count: number;
  spontaneous_clean_uses: number;
  last_practiced_at: string | null;
  scheduled_for: Generated<string>;
  created_at: Generated<string>;
  updated_at: Generated<string>;
}

export interface ErrorEvidencesTable {
  id: string;
  pattern_id: string;
  source_type: string;
  source_submission_id: string | null;
  original_sentence_en: string;
  corrected_sentence_en: string;
  explanation_es: string | null;
  occurred_at: Generated<string>;
}

export interface ErrorPatternPacksTable {
  pattern_id: string;
  contrastive_rule_es: string;
  anchor_examples_json: string;
  contrast_drills_json: string;
  variable_cloze_drills_json: string;
  model_used: string | null;
  generated_at: Generated<string>;
}

export interface ErrorDrillLogsTable {
  id: string;
  pattern_id: string;
  stage_at_attempt: number;
  drill_type: string;
  is_correct: number;
  was_minor_typo: number;
  elapsed_ms: number;
  practiced_at: Generated<string>;
}

export interface WritingSubmissionsTable {
  id: string;
  user_id: string;
  submission_mode: string;
  style_mode: string;
  topic_format: string;
  prompt_title: string | null;
  user_text: string;
  word_count: number;
  target_cefr: string;
  status: string;
  duration_seconds: number | null;
  submitted_at: Generated<string>;
}

export interface WritingDraftRevisionsTable {
  id: string;
  submission_id: string;
  revision_number: number;
  draft_text: string;
  ai_hints_json: string | null;
  resolved_hints_count: number;
  created_at: Generated<string>;
}

export interface WritingEvaluationsTable {
  id: string;
  submission_id: string;
  model_used: string;
  clean_structural_version: string;
  native_natural_version: string;
  natural_contrasts_json: string;
  qualitative_notes_json: string;
  next_focus_es: string;
  overall_feedback_es: string;
  achievements_es_json: string;
  corrections_json: string;
  probation_checks_json: string;
  resolved_hint_ids_json: string;
  lexical_variety_score: number;
  self_repair_rate: number | null;
  errors_per_100_words: number;
  evaluated_at: Generated<string>;
}

export interface StudyActivityLogsTable {
  id: string;
  user_id: string;
  activity_date: string;
  plan_task_id: string | null;
  module: string;
  duration_minutes: number;
  is_minimum_viable_day: number;
  created_at: Generated<string>;
}

export interface UserStreaksTable {
  id: string;
  user_id: string;
  current_streak: number;
  longest_streak: number;
  last_activity_date: string | null;
  available_freezes: number;
  is_in_grace_period: number;
  updated_at: Generated<string>;
}

export interface NotificationSettingsTable {
  user_id: string;
  enabled: Generated<number>;
  reminder_time: Generated<string>;
  evening_nudge_enabled: Generated<number>;
  evening_nudge_time: Generated<string>;
  quiet_hours_start: Generated<string>;
  quiet_hours_end: Generated<string>;
  minimize_to_tray: Generated<number>;
  updated_at: Generated<string>;
}

export interface NotificationLogsTable {
  id: string;
  user_id: string;
  notification_type: string;
  title: string;
  body: string;
  sent_at: Generated<string>;
}

export interface AppSettingsTable {
  key: string;
  value: string;
  updated_at: Generated<string>;
}

export interface StudyPlanDailyLogsTable {
  date: string;
  task_id: string;
  completed_at: Generated<string>;
}

export interface DatabaseSchema {
  learner_profile: LearnerProfileTable;
  capture_inbox: CaptureInboxTable;
  vocab_items: VocabItemsTable;
  vocab_context_examples: VocabContextExamplesTable;
  srs_cards: SrsCardsTable;
  review_logs: ReviewLogsTable;
  error_patterns: ErrorPatternsTable;
  error_evidences: ErrorEvidencesTable;
  error_pattern_packs: ErrorPatternPacksTable;
  error_drill_logs: ErrorDrillLogsTable;
  writing_submissions: WritingSubmissionsTable;
  writing_draft_revisions: WritingDraftRevisionsTable;
  writing_evaluations: WritingEvaluationsTable;
  study_activity_logs: StudyActivityLogsTable;
  user_streaks: UserStreaksTable;
  notification_settings: NotificationSettingsTable;
  notification_logs: NotificationLogsTable;
  app_settings: AppSettingsTable;
  study_plan_daily_logs: StudyPlanDailyLogsTable;
}
