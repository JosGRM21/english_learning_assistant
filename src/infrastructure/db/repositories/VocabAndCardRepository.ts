import { Kysely, sql } from 'kysely';
import { generateId } from '@/shared/utils/id';
import type { DatabaseSchema } from '../../../core/types/database';
import type {
  IrregularVerbForms,
  MasteryStatus,
  PartOfSpeech,
  VocabContextExample,
  VocabItem,
  VocabWithExamples,
} from '../../../core/types/vocab';
import type { CefrLevel, SourceOrigin } from '../../../core/types/profile';
import type {
  CardState,
  ExecutedModality,
  ReviewLog,
  ReviewModality,
  SrsCard,
} from '../../../core/types/srs';
import { safeJsonParse } from '@/shared/utils/json';

export class VocabRepository {
  constructor(private readonly db: Kysely<DatabaseSchema>) {}

  private mapItem(row: {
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
    created_at: string;
  }): VocabItem {
    return {
      id: row.id,
      word: row.word,
      partOfSpeech: row.part_of_speech as PartOfSpeech,
      definitionEn: row.definition_en,
      translationEs: row.translation_es,
      ipaGeneralAmerican: row.ipa_general_american,
      ipaReceivedPronunciation: row.ipa_received_pronunciation,
      cefrLevel: row.cefr_level as CefrLevel,
      masteryStatus: row.mastery_status as MasteryStatus,
      isIrregularVerb: Boolean(row.is_irregular_verb),
      irregularForms: row.irregular_forms_json
        ? safeJsonParse<IrregularVerbForms | null>(row.irregular_forms_json, null)
        : null,
      isSeparablePhrasal:
        row.is_separable_phrasal === null ? null : Boolean(row.is_separable_phrasal),
      isFalseFriend: Boolean(row.is_false_friend),
      practicalNoteEs: row.practical_note_es,
      collocations: safeJsonParse<string[]>(row.collocations_json, []),
      grammarPattern: row.grammar_pattern,
      personalMnemonic: row.personal_mnemonic,
      sourceOrigin: row.source_origin as SourceOrigin,
      createdAt: row.created_at,
    };
  }

  private async getExamplesForVocab(vocabId: string): Promise<VocabContextExample[]> {
    const rows = await this.db
      .selectFrom('vocab_context_examples')
      .selectAll()
      .where('vocab_id', '=', vocabId)
      .orderBy('created_at', 'asc')
      .execute();

    return rows.map((r) => ({
      id: r.id,
      vocabId: r.vocab_id,
      sentenceEn: r.sentence_en,
      sentenceEs: r.sentence_es,
      clozeTarget: r.cloze_target,
      cefrLevel: r.cefr_level as CefrLevel,
      createdAt: r.created_at,
    }));
  }

  public async listAllWithExamples(): Promise<VocabWithExamples[]> {
    const [items, examples] = await Promise.all([
      this.db.selectFrom('vocab_items').selectAll().orderBy('created_at', 'desc').execute(),
      this.db.selectFrom('vocab_context_examples').selectAll().orderBy('created_at', 'asc').execute(),
    ]);

    const exMap = new Map<string, VocabContextExample[]>();
    for (const ex of examples) {
      const list = exMap.get(ex.vocab_id) ?? [];
      list.push({
        id: ex.id,
        vocabId: ex.vocab_id,
        sentenceEn: ex.sentence_en,
        sentenceEs: ex.sentence_es,
        clozeTarget: ex.cloze_target,
        cefrLevel: ex.cefr_level as CefrLevel,
        createdAt: ex.created_at,
      });
      exMap.set(ex.vocab_id, list);
    }

    return items.map((row) => ({
      ...this.mapItem(row),
      examples: exMap.get(row.id) ?? [],
    }));
  }

  public async createVocabWithCard(input: {
    word: string;
    partOfSpeech: PartOfSpeech;
    definitionEn: string;
    translationEs: string;
    ipaGeneralAmerican?: string;
    ipaReceivedPronunciation?: string | null;
    cefrLevel?: CefrLevel;
    isIrregularVerb?: boolean;
    irregularForms?: IrregularVerbForms | null;
    isSeparablePhrasal?: boolean | null;
    isFalseFriend?: boolean;
    practicalNoteEs?: string | null;
    collocations?: string[];
    grammarPattern?: string | null;
    personalMnemonic?: string | null;
    sourceOrigin?: SourceOrigin;
    examples: Array<{
      sentenceEn: string;
      sentenceEs: string;
      clozeTarget?: string;
      cefrLevel?: CefrLevel;
    }>;
  }): Promise<VocabWithExamples> {
    const vocabId = generateId('voc');
    const cardId = generateId('card');
    const cefr = input.cefrLevel ?? 'B1';

    await this.db.transaction().execute(async (trx) => {
      await trx
        .insertInto('vocab_items')
        .values({
          id: vocabId,
          word: input.word.trim(),
          part_of_speech: input.partOfSpeech,
          definition_en: input.definitionEn.trim(),
          translation_es: input.translationEs.trim(),
          ipa_general_american: input.ipaGeneralAmerican ?? '',
          ipa_received_pronunciation: input.ipaReceivedPronunciation ?? null,
          cefr_level: cefr,
          mastery_status: 'LEARNING',
          is_irregular_verb: input.isIrregularVerb ? 1 : 0,
          irregular_forms_json: input.irregularForms ? JSON.stringify(input.irregularForms) : null,
          is_separable_phrasal:
            input.isSeparablePhrasal === null || input.isSeparablePhrasal === undefined
              ? null
              : input.isSeparablePhrasal
                ? 1
                : 0,
          is_false_friend: input.isFalseFriend ? 1 : 0,
          practical_note_es: input.practicalNoteEs ?? null,
          collocations_json: JSON.stringify(input.collocations ?? []),
          grammar_pattern: input.grammarPattern ?? null,
          personal_mnemonic: input.personalMnemonic ?? null,
          source_origin: input.sourceOrigin ?? 'MANUAL',
        })
        .execute();

      for (const ex of input.examples) {
        if (!ex.sentenceEn.trim()) continue;
        await trx
          .insertInto('vocab_context_examples')
          .values({
            id: generateId('ex'),
            vocab_id: vocabId,
            sentence_en: ex.sentenceEn.trim(),
            sentence_es: ex.sentenceEs.trim(),
            cloze_target: (ex.clozeTarget || input.word).trim(),
            cefr_level: ex.cefrLevel ?? cefr,
          })
          .execute();
      }

      await trx
        .insertInto('srs_cards')
        .values({
          id: cardId,
          user_id: 'user_local',
          target_type: 'VOCAB',
          target_id: vocabId,
          state: 'NEW',
          stability: 0,
          difficulty: 5.0,
          reps: 0,
          lapses: 0,
          consecutive_lapses: 0,
          is_leech: 0,
          preferred_modality: 'AUTO',
          visual_ok: 0,
          audio_ok: 0,
          production_ok: 0,
          is_suspended: 0,
        })
        .execute();
    });

    const created = await this.db
      .selectFrom('vocab_items')
      .selectAll()
      .where('id', '=', vocabId)
      .executeTakeFirstOrThrow();
    const examples = await this.getExamplesForVocab(vocabId);
    return { ...this.mapItem(created), examples };
  }

  public async addContextExample(
    vocabId: string,
    example: { sentenceEn: string; sentenceEs: string; clozeTarget: string; cefrLevel?: CefrLevel },
  ): Promise<VocabContextExample> {
    const id = generateId('ex');
    await this.db
      .insertInto('vocab_context_examples')
      .values({
        id,
        vocab_id: vocabId,
        sentence_en: example.sentenceEn.trim(),
        sentence_es: example.sentenceEs.trim(),
        cloze_target: example.clozeTarget.trim(),
        cefr_level: example.cefrLevel ?? 'B1',
      })
      .execute();

    const row = await this.db
      .selectFrom('vocab_context_examples')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();

    return {
      id: row.id,
      vocabId: row.vocab_id,
      sentenceEn: row.sentence_en,
      sentenceEs: row.sentence_es,
      clozeTarget: row.cloze_target,
      cefrLevel: row.cefr_level as CefrLevel,
      createdAt: row.created_at,
    };
  }

  public async updateVocabMnemonicAndNote(
    vocabId: string,
    patch: { personalMnemonic?: string | null; practicalNoteEs?: string | null },
  ): Promise<void> {
    await this.db
      .updateTable('vocab_items')
      .set({
        ...(patch.personalMnemonic !== undefined
          ? { personal_mnemonic: patch.personalMnemonic }
          : {}),
        ...(patch.practicalNoteEs !== undefined
          ? { practical_note_es: patch.practicalNoteEs }
          : {}),
      })
      .where('id', '=', vocabId)
      .execute();
  }

  public async updateMasteryStatus(vocabId: string, masteryStatus: MasteryStatus): Promise<void> {
    await this.db
      .updateTable('vocab_items')
      .set({ mastery_status: masteryStatus })
      .where('id', '=', vocabId)
      .execute();
  }

  public async promoteWordsToProductive(words: string[]): Promise<void> {
    if (words.length === 0) return;
    const lowered = words.map((w) => w.trim().toLowerCase()).filter(Boolean);
    if (lowered.length === 0) return;

    await this.db
      .updateTable('vocab_items')
      .set({ mastery_status: 'PRODUCTIVE_MASTERY' })
      .where(sql`LOWER(word)`, 'in', lowered)
      .where('mastery_status', 'in', ['LEARNING', 'RECEPTIVE_MASTERY'])
      .execute();
  }

  public async deleteVocab(vocabId: string): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      await trx.deleteFrom('srs_cards').where('target_id', '=', vocabId).execute();
      await trx.deleteFrom('vocab_items').where('id', '=', vocabId).execute();
    });
  }
}

export class CardRepository {
  constructor(private readonly db: Kysely<DatabaseSchema>) {}

  private mapCard(row: {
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
    scheduled_for: string;
    created_at: string;
    preferred_modality: string;
    visual_ok: number;
    audio_ok: number;
    production_ok: number;
    is_suspended: number;
  }): SrsCard {
    return {
      id: row.id,
      userId: row.user_id,
      targetType: row.target_type as 'VOCAB',
      targetId: row.target_id,
      state: row.state as CardState,
      stability: row.stability,
      difficulty: row.difficulty,
      reps: row.reps,
      lapses: row.lapses,
      consecutiveLapses: row.consecutive_lapses,
      isLeech: Boolean(row.is_leech),
      lastReviewedAt: row.last_reviewed_at,
      scheduledFor: row.scheduled_for,
      createdAt: row.created_at,
      preferredModality: row.preferred_modality as ReviewModality,
      visualOk: Boolean(row.visual_ok),
      audioOk: Boolean(row.audio_ok),
      productionOk: Boolean(row.production_ok),
      isSuspended: Boolean(row.is_suspended),
    };
  }

  public async listAllCards(userId = 'user_local'): Promise<SrsCard[]> {
    const rows = await this.db
      .selectFrom('srs_cards')
      .selectAll()
      .where('user_id', '=', userId)
      .execute();
    return rows.map((r) => this.mapCard(r));
  }

  public async saveReviewResult(
    card: SrsCard,
    log: Omit<ReviewLog, 'id' | 'cardId' | 'reviewedAt'>,
  ): Promise<void> {
    const logId = generateId('rlog');
    await this.db.transaction().execute(async (trx) => {
      await trx
        .updateTable('srs_cards')
        .set({
          state: card.state,
          stability: card.stability,
          difficulty: card.difficulty,
          reps: card.reps,
          lapses: card.lapses,
          consecutive_lapses: card.consecutiveLapses,
          is_leech: card.isLeech ? 1 : 0,
          last_reviewed_at: card.lastReviewedAt,
          scheduled_for: card.scheduledFor,
          preferred_modality: card.preferredModality,
          visual_ok: card.visualOk ? 1 : 0,
          audio_ok: card.audioOk ? 1 : 0,
          production_ok: card.productionOk ? 1 : 0,
          is_suspended: card.isSuspended ? 1 : 0,
        })
        .where('id', '=', card.id)
        .execute();

      await trx
        .insertInto('review_logs')
        .values({
          id: logId,
          card_id: card.id,
          rating: log.rating,
          state_before: log.stateBefore,
          stability_before: log.stabilityBefore,
          difficulty_before: log.difficultyBefore,
          new_stability: log.newStability,
          new_difficulty: log.newDifficulty,
          elapsed_ms: log.elapsedMs,
          modality_used: log.modalityUsed,
          is_intraday_requeue: log.isIntradayRequeue ? 1 : 0,
        })
        .execute();
    });
  }

  public async setSuspended(cardId: string, suspended: boolean): Promise<void> {
    await this.db
      .updateTable('srs_cards')
      .set({ is_suspended: suspended ? 1 : 0 })
      .where('id', '=', cardId)
      .execute();
  }

  public async resetLeechCard(cardId: string): Promise<void> {
    await this.db
      .updateTable('srs_cards')
      .set({
        state: 'NEW',
        stability: 0,
        difficulty: 5.0,
        consecutive_lapses: 0,
        is_leech: 0,
        is_suspended: 0,
        scheduled_for: new Date().toISOString(),
      })
      .where('id', '=', cardId)
      .execute();
  }

  public async listRecentReviewLogs(limit = 200): Promise<ReviewLog[]> {
    const rows = await this.db
      .selectFrom('review_logs')
      .selectAll()
      .orderBy('reviewed_at', 'desc')
      .limit(limit)
      .execute();

    return rows.map((r) => ({
      id: r.id,
      cardId: r.card_id,
      rating: r.rating as 1 | 2 | 3 | 4,
      stateBefore: r.state_before as CardState,
      stabilityBefore: r.stability_before,
      difficultyBefore: r.difficulty_before,
      newStability: r.new_stability,
      newDifficulty: r.new_difficulty,
      elapsedMs: r.elapsed_ms,
      modalityUsed: r.modality_used as ExecutedModality,
      isIntradayRequeue: Boolean(r.is_intraday_requeue),
      reviewedAt: r.reviewed_at,
    }));
  }

  public async countNewIntroducedToday(dateStr: string): Promise<number> {
    const res = await this.db
      .selectFrom('review_logs')
      .select(sql<number>`COUNT(DISTINCT card_id)`.as('cnt'))
      .where('state_before', '=', 'NEW')
      .where(sql`SUBSTR(reviewed_at, 1, 10)`, '=', dateStr)
      .executeTakeFirst();
    return Number(res?.cnt ?? 0);
  }
}
