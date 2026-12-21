import { describe, expect, it } from 'vitest';
import { Kysely, sql } from 'kysely';
import type { DatabaseSchema } from '../../core/types/database';
import { SqlJsDialect } from '../db/dialects/SqlJsDialect';
import { createTestDatabase, initializeDatabase } from '../db/database';
import {
  LearnerProfileRepository,
  CaptureInboxRepository,
} from '../db/repositories/ProfileAndInboxRepository';
import { VocabRepository, CardRepository } from '../db/repositories/VocabAndCardRepository';
import { ErrorCorrectionRepository } from '../db/repositories/ErrorCorrectionRepository';
import { WritingRepository } from '../db/repositories/WritingRepository';
import { StudyActivityRepository } from '../db/repositories/ActivityAndSystemRepository';
import { BackupManager, RestoreService } from '../backup/BackupService';
import { MockAiGateway } from '../ai/MockAiGateway';
import { mapErrorPatternPackResponse } from '../ai/mappers';

describe('Infrastructure Integration (Schema v12 + Repos + Backup v3 + MockAI)', () => {
  it('auto-rebuilds older DB cleanly into v12 schema without legacy tables', async () => {
    const db = new Kysely<DatabaseSchema>({ dialect: new SqlJsDialect() });
    await sql
      .raw(`CREATE TABLE old_table (id TEXT PRIMARY KEY); PRAGMA user_version = 10;`)
      .execute(db);

    await initializeDatabase(db);

    const ver = await sql<{ user_version: number }>`PRAGMA user_version`.execute(db);
    expect(Number(ver.rows[0]?.user_version)).toBe(12);

    const removed = await sql<{ name: string }>`
      SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('old_table', 'reading_texts', 'dictation_error_logs', 'fluency_sessions')
    `.execute(db);
    expect(removed.rows).toHaveLength(0);

    // Arbitrary Gemini model IDs work with qualitative writing evaluations
    const writingRepo = new WritingRepository(db);
    const sub = await writingRepo.createSubmission({
      submissionMode: 'QUICK',
      styleMode: 'NATURAL',
      topicFormat: 'EXTERNAL_REACTION',
      userText: 'I watched a really interesting documentary yesterday and learned a lot.',
      targetCefr: 'B1',
    });
    const ev = await writingRepo.saveEvaluation({
      submissionId: sub.id,
      modelUsed: 'gemini-4.5-pro-experimental',
      cleanStructuralVersion: sub.userText,
      nativeNaturalVersion: sub.userText,
      naturalContrasts: [],
      qualitativeNotes: {
        clarityEs: 'Muy claro.',
        varietyEs: 'Buen vocabulario.',
        flowEs: 'Fluido.',
        naturalnessEs: 'Suena natural.',
      },
      nextFocusEs: 'Prueba usar un conector nuevo.',
      overallFeedbackEs: 'Bien.',
      achievementsEs: [],
      corrections: [],
      probationChecks: [],
      resolvedHintIds: [],
      lexicalVarietyScore: 2.1,
      selfRepairRate: null,
      errorsPer100Words: 0,
    });
    expect(ev.modelUsed).toBe('gemini-4.5-pro-experimental');
    expect(ev.selfRepairRate).toBeNull();
  });

  it('supports persistence across Inbox, Vocab, 3-step Error Correction, Activity Logs, and Backup/Restore v3', async () => {
    const db = await createTestDatabase();
    const profileRepo = new LearnerProfileRepository(db);
    const inboxRepo = new CaptureInboxRepository(db);
    const vocabRepo = new VocabRepository(db);
    const cardRepo = new CardRepository(db);
    const errorRepo = new ErrorCorrectionRepository(db);
    const activityRepo = new StudyActivityRepository(db);
    const mockAi = new MockAiGateway();

    const prof = await profileRepo.updateProfile({
      currentCefr: 'B2',
      onboardingCompleted: true,
    });
    expect(prof.currentCefr).toBe('B2');

    const cap = await inboxRepo.addCapture({
      rawExpression: 'look forward to',
      sourceSentence: 'I look forward to meeting you.',
      sourceOrigin: 'EXTERNAL',
    });
    const enriched = await mockAi.lookupVocabWord(cap.rawExpression, cap.sourceSentence ?? undefined);
    const vocab = await vocabRepo.createVocabWithCard({
      word: enriched.word,
      partOfSpeech: enriched.part_of_speech,
      definitionEn: enriched.definition_en,
      translationEs: enriched.translation_es,
      examples: [
        {
          sentenceEn: enriched.primary_example.sentence_en,
          sentenceEs: enriched.primary_example.sentence_es,
          clozeTarget: enriched.primary_example.cloze_target,
        },
      ],
    });
    await inboxRepo.markProcessed(cap.id, vocab.id);
    expect(await inboxRepo.countPending()).toBe(0);
    expect(await cardRepo.listAllCards()).toHaveLength(1);

    // 3-step Error Correction deduplication (0-AI on relapse)
    const first = await errorRepo.upsertPatternFromEvidence({
      patternKey: 'PREP_DEPEND_ON',
      categoryCode: 'L1_PREPOSITION_CALQUE',
      titleEs: 'Usar depend on',
      isL1SpanishTransfer: true,
      severity: 'HIGH',
      sourceType: 'WRITING_CORRECTION',
      originalSentenceEn: 'It depends of you.',
      correctedSentenceEn: 'It depends on you.',
    });
    expect(first.isNewPattern).toBe(true);

    const pack = await mockAi.generateErrorPatternPack({
      patternKey: 'PREP_DEPEND_ON',
      categoryCode: 'L1_PREPOSITION_CALQUE',
      titleEs: 'Usar depend on',
      isL1SpanishTransfer: true,
      severity: 'HIGH',
      originalSentenceEn: 'It depends of you.',
      correctedSentenceEn: 'It depends on you.',
    });
    await errorRepo.savePatternPack(
      mapErrorPatternPackResponse(first.pattern.id, pack, 'gemini-3.8-flash'),
    );

    const second = await errorRepo.upsertPatternFromEvidence({
      patternKey: 'PREP_DEPEND_ON',
      categoryCode: 'L1_PREPOSITION_CALQUE',
      titleEs: 'Usar depend on',
      isL1SpanishTransfer: true,
      severity: 'HIGH',
      sourceType: 'WRITING_CORRECTION',
      originalSentenceEn: 'Results depend of effort.',
      correctedSentenceEn: 'Results depend on effort.',
    });
    expect(second.isNewPattern).toBe(false);
    expect(second.pattern.relapseCount).toBe(1);
    expect(await errorRepo.listEvidencesForPattern(first.pattern.id)).toHaveLength(2);

    await activityRepo.logActivity({
      activityDate: '2026-12-20',
      module: 'REVIEW',
      durationMinutes: 10,
    });

    const backupMgr = new BackupManager();
    const exported = await backupMgr.exportDatabase(db);
    expect(exported.version).toBe('3.0.0');
    const parsed = backupMgr.parse(backupMgr.serialize(exported));

    const freshDb = await createTestDatabase();
    await new RestoreService().restoreDatabase(freshDb, parsed);
    expect(await new VocabRepository(freshDb).listAllWithExamples()).toHaveLength(1);
    expect(await new ErrorCorrectionRepository(freshDb).listPatterns()).toHaveLength(1);
  });
});
