import type { NextStepSuggestion, WritingContextPayload } from '../types/coordinator';
import type { ErrorCategoryCode, ErrorDrillLog, ErrorPattern } from '../types/error-correction';
import type { VocabWithExamples } from '../types/vocab';

export class DailyFlowCoordinator {
  /**
   * Transparent priority rule for Home "Tu siguiente paso hoy" without opaque weighted formulas.
   */
  public static computeNextStep(params: {
    dueReviewCount: number;
    dueErrorCount: number;
    pendingInboxCount: number;
    didWriteToday: boolean;
    didOralToday: boolean;
    isMinimumViableDay: boolean;
    minimumViableMinutes: number;
  }): NextStepSuggestion {
    if (params.dueReviewCount > 0) {
      const est = Math.max(3, Math.min(12, Math.ceil(params.dueReviewCount * 0.25)));
      return {
        id: 'step_smart_review',
        actionType: 'SMART_REVIEW',
        titleEs: 'Repasar tarjetas pendientes',
        rationaleEs: `Tienes ${params.dueReviewCount} tarjeta${params.dueReviewCount === 1 ? '' : 's'} lista${params.dueReviewCount === 1 ? '' : 's'} hoy${
          params.dueErrorCount > 0
            ? ` y ${params.dueErrorCount} error${params.dueErrorCount === 1 ? '' : 'es'} por reforzar`
            : ''
        }.`,
        estimatedMinutes: params.isMinimumViableDay ? Math.min(est, Math.max(5, Math.ceil(params.minimumViableMinutes * 0.6))) : est,
        targetTab: 'vocab_srs',
        targetSubTab: 'review',
      };
    }

    if (params.dueErrorCount > 0) {
      return {
        id: 'step_error_correction',
        actionType: 'ERROR_CORRECTION',
        titleEs: 'Practicar tus errores frecuentes',
        rationaleEs: `Tienes ${params.dueErrorCount} punto${params.dueErrorCount === 1 ? '' : 's'} clave listo${params.dueErrorCount === 1 ? '' : 's'} para practicar en 3–5 minutos.`,
        estimatedMinutes: 4,
        targetTab: 'error_correction',
      };
    }

    if (params.pendingInboxCount > 0) {
      return {
        id: 'step_process_inbox',
        actionType: 'PROCESS_INBOX',
        titleEs: 'Ordenar frases capturadas',
        rationaleEs: `Guardaste ${params.pendingInboxCount} expresión${params.pendingInboxCount === 1 ? '' : 'es'} en tu bandeja esperando pasar a tu vocabulario.`,
        estimatedMinutes: 3,
        targetTab: 'vocab_srs',
        targetSubTab: 'inbox',
      };
    }

    if (!params.didWriteToday) {
      return {
        id: 'step_writing_quick',
        actionType: 'WRITING_PRACTICE',
        titleEs: 'Práctica rápida de escritura',
        rationaleEs: 'Escribe un párrafo breve reaccionando a algo que viste o leíste fuera de la app.',
        estimatedMinutes: 5,
        targetTab: 'writing',
      };
    }

    return {
      id: 'step_oral_practice',
      actionType: 'ORAL_PRACTICE',
      titleEs: params.didOralToday ? 'Otra ronda corta hablando' : 'Soltar la lengua en voz alta',
      rationaleEs: 'Repite una misma idea en rondas rápidas (4-3-2) o imita frases cortas de oído.',
      estimatedMinutes: params.isMinimumViableDay ? Math.min(6, params.minimumViableMinutes) : 8,
      targetTab: 'oral',
    };
  }

  /**
   * Builds Writing Studio context connecting Vocabulary, Error Correction, and real hint depth.
   */
  public static buildWritingContext(params: {
    vocab: VocabWithExamples[];
    errorPatterns: ErrorPattern[];
    errorExamplesMap: Record<string, string>;
    errorDrillLogs: ErrorDrillLog[];
  }): WritingContextPayload {
    const targetWords = params.vocab
      .filter((v) => v.masteryStatus !== 'PRODUCTIVE_MASTERY')
      .slice(0, 6)
      .map((v) => ({ word: v.word, irregularForms: v.irregularForms }));

    const activeSorted = params.errorPatterns
      .filter((p) => p.status === 'ACTIVE')
      .sort((a, b) => {
        if (b.relapseCount !== a.relapseCount) return b.relapseCount - a.relapseCount;
        return new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime();
      });

    const topErrorReminders = activeSorted.slice(0, 2).map((p) => ({
      patternKey: p.patternKey,
      titleEs: p.titleEs,
      tipEs: params.errorExamplesMap[p.id] ? `Ejemplo natural: "${params.errorExamplesMap[p.id]}"` : 'Vigila este patrón al escribir.',
    }));

    const probationPatterns = params.errorPatterns
      .filter((p) => p.status === 'PROBATION')
      .map((p) => ({ patternKey: p.patternKey, titleEs: p.titleEs }));

    const patternCatMap = new Map<string, ErrorCategoryCode>(
      params.errorPatterns.map((p) => [p.id, p.categoryCode]),
    );
    const statsByCat = new Map<ErrorCategoryCode, { relapses: number; passed: number; failed: number }>();

    for (const p of params.errorPatterns) {
      const entry = statsByCat.get(p.categoryCode) ?? { relapses: 0, passed: 0, failed: 0 };
      entry.relapses += p.relapseCount;
      statsByCat.set(p.categoryCode, entry);
    }

    for (const log of params.errorDrillLogs) {
      const cat = patternCatMap.get(log.patternId);
      if (!cat) continue;
      const entry = statsByCat.get(cat) ?? { relapses: 0, passed: 0, failed: 0 };
      if (log.isCorrect) entry.passed += 1;
      else if (!log.wasMinorTypo) entry.failed += 1;
      statsByCat.set(cat, entry);
    }

    const categoryHintDepth: Partial<Record<ErrorCategoryCode, 'SUBTLE' | 'DIRECT'>> = {};
    for (const [cat, stats] of statsByCat.entries()) {
      categoryHintDepth[cat] = stats.relapses >= 2 || stats.failed > stats.passed ? 'DIRECT' : 'SUBTLE';
    }

    return {
      targetWords,
      topErrorReminders,
      probationPatterns,
      categoryHintDepth,
    };
  }
}
