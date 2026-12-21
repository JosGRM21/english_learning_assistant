import { useCallback, useEffect, useRef, useState } from 'react';
import { DailyFlowCoordinator } from '@/core/coordinator/DailyFlowCoordinator';
import { ErrorMasteryModel } from '@/core/error-correction/ErrorMasteryModel';
import { TextComplexityAnalyzer, VocabUsageMatcher } from '@/core/text/TextAnalyzers';
import type { WritingContextPayload } from '@/core/types/coordinator';
import type {
  WritingEvaluation,
  WritingHintItem,
  WritingStyleMode,
  WritingSubmission,
  WritingTopicFormat,
} from '@/core/types/writing';
import { getLocalDateString } from '@/shared/utils/date';
import { useAiGateway, useDatabase, useProfile } from '@/shared/hooks/useAppContexts';
import {
  buildPromptTitle,
  getNextPromptIndex,
  isValidTopicFormat,
  WRITING_FORMAT_MAP,
} from '../constants/writingPrompts';

const AUTOSAVE_KEY = 'ela_writing_draft_autosave';

interface AutosavedDraft {
  mode: 'quick' | 'guided';
  styleMode: WritingStyleMode;
  topicFormat: WritingTopicFormat;
  promptIndex: number;
  contextNote: string;
  draft1: string;
}

function loadAutosave(): AutosavedDraft | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AutosavedDraft>;
    const topicFormat: WritingTopicFormat = isValidTopicFormat(parsed.topicFormat)
      ? parsed.topicFormat
      : 'EXTERNAL_REACTION';
    const maxIdx = WRITING_FORMAT_MAP[topicFormat].promptsEs.length - 1;
    const promptIndex =
      typeof parsed.promptIndex === 'number' && parsed.promptIndex >= 0 && parsed.promptIndex <= maxIdx
        ? parsed.promptIndex
        : 0;
    return {
      mode: parsed.mode === 'guided' ? 'guided' : 'quick',
      styleMode: parsed.styleMode === 'FORMAL' ? 'FORMAL' : 'NATURAL',
      topicFormat,
      promptIndex,
      contextNote: typeof parsed.contextNote === 'string' ? parsed.contextNote : '',
      draft1: typeof parsed.draft1 === 'string' ? parsed.draft1 : '',
    };
  } catch {
    return null;
  }
}

function clearAutosave(): void {
  try {
    localStorage.removeItem(AUTOSAVE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function useWritingSession(params: {
  initialPromptText?: string;
  initialPromptTitle?: string;
}) {
  const { writingRepo, errorRepo, vocabRepo, activityRepo } = useDatabase();
  const { profile } = useProfile();
  const { aiGateway, defaultModel } = useAiGateway();

  const hasInitial = Boolean(params.initialPromptTitle || params.initialPromptText);
  const [saved] = useState<AutosavedDraft | null>(() => (hasInitial ? null : loadAutosave()));

  const initialFormat: WritingTopicFormat = saved?.topicFormat ?? 'EXTERNAL_REACTION';
  const [mode, setMode] = useState<'quick' | 'guided'>(
    params.initialPromptTitle ? 'quick' : saved?.mode ?? 'quick',
  );
  const [styleMode, setStyleMode] = useState<WritingStyleMode>(saved?.styleMode ?? 'NATURAL');
  const [topicFormat, setTopicFormat] = useState<WritingTopicFormat>(initialFormat);
  const [promptIndex, setPromptIndex] = useState<number>(() =>
    saved ? saved.promptIndex : getNextPromptIndex(initialFormat),
  );
  const [contextNote, setContextNote] = useState<string>(
    params.initialPromptTitle ?? saved?.contextNote ?? '',
  );
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [draft1, setDraft1] = useState(params.initialPromptText ?? saved?.draft1 ?? '');
  const [draft2, setDraft2] = useState('');
  const [hints, setHints] = useState<WritingHintItem[]>([]);
  const [hintsTotalForResults, setHintsTotalForResults] = useState<number | null>(null);
  const [encouragementEs, setEncouragementEs] = useState('');
  const [submissionId, setSubmissionId] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<WritingEvaluation | null>(null);
  const [activatedWords, setActivatedWords] = useState<string[]>([]);
  const [savedPatternKeysForSubmission, setSavedPatternKeysForSubmission] = useState<string[]>([]);
  const [isViewingHistory, setIsViewingHistory] = useState(false);

  const [writingContext, setWritingContext] = useState<WritingContextPayload | null>(null);
  const [existingPatternKeys, setExistingPatternKeys] = useState<Set<string>>(new Set());
  const [patternKeysWithPacks, setPatternKeysWithPacks] = useState<Set<string>>(new Set());
  const [patternTitlesMap, setPatternTitlesMap] = useState<Record<string, string>>({});
  const [historyList, setHistoryList] = useState<
    Array<{ submission: WritingSubmission; evaluation: WritingEvaluation | null }>
  >([]);
  const [loadingAi, setLoadingAi] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingModeSwitch, setPendingModeSwitch] = useState<'quick' | 'guided' | null>(null);

  const startTimeRef = useRef(Date.now());
  const minWords = mode === 'quick' ? 20 : 40;
  const minDraft2Words = 15;
  const promptGuide =
    WRITING_FORMAT_MAP[topicFormat].promptsEs[promptIndex] ??
    WRITING_FORMAT_MAP[topicFormat].promptsEs[0];
  const promptTitle = buildPromptTitle(topicFormat, promptIndex, contextNote);

  // Autosave Draft 1 while actively composing in Step 1
  useEffect(() => {
    if (step !== 1 || isViewingHistory) return;
    try {
      const payload: AutosavedDraft = {
        mode,
        styleMode,
        topicFormat,
        promptIndex,
        contextNote,
        draft1,
      };
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
  }, [step, isViewingHistory, mode, styleMode, topicFormat, promptIndex, contextNote, draft1]);

  const loadContext = useCallback(async () => {
    if (!profile || !vocabRepo || !errorRepo || !writingRepo) return;
    const [vocab, patterns, packs, exampleMap, drillLogs, history] = await Promise.all([
      vocabRepo.listAllWithExamples(),
      errorRepo.listPatterns(),
      errorRepo.listPacks(),
      errorRepo.getLatestExampleMap(),
      errorRepo.listDrillLogs(200),
      writingRepo.listHistory(15),
    ]);

    const titlesMap: Record<string, string> = {};
    const keys = new Set<string>();
    const keysWithPacks = new Set<string>();
    for (const p of patterns) {
      titlesMap[p.patternKey] = p.titleEs;
      keys.add(p.patternKey);
      if (packs.has(p.id)) {
        keysWithPacks.add(p.patternKey);
      }
    }
    setPatternTitlesMap(titlesMap);
    setExistingPatternKeys(keys);
    setPatternKeysWithPacks(keysWithPacks);

    const ctx = DailyFlowCoordinator.buildWritingContext({
      vocab,
      errorPatterns: patterns,
      errorExamplesMap: exampleMap,
      errorDrillLogs: drillLogs,
    });
    setWritingContext(ctx);
    setHistoryList(history);
  }, [profile, vocabRepo, errorRepo, writingRepo]);

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  const selectTopicFormat = (fmt: WritingTopicFormat) => {
    setTopicFormat(fmt);
    setPromptIndex(getNextPromptIndex(fmt));
    setContextNote('');
  };

  const cyclePrompt = () => {
    setPromptIndex((prev) => getNextPromptIndex(topicFormat, prev));
    setContextNote('');
  };

  const requestModeChange = (nextMode: 'quick' | 'guided') => {
    if (nextMode === mode) return;
    if (step === 2 && hints.length > 0) {
      setPendingModeSwitch(nextMode);
      return;
    }
    setMode(nextMode);
    setStep(1);
    setErrorMsg(null);
    setPendingModeSwitch(null);
  };

  const confirmModeChange = () => {
    if (!pendingModeSwitch) return;
    setMode(pendingModeSwitch);
    setStep(1);
    setHints([]);
    setDraft2('');
    setEncouragementEs('');
    setSubmissionId(null);
    setErrorMsg(null);
    setPendingModeSwitch(null);
  };

  const cancelModeChange = () => {
    setPendingModeSwitch(null);
  };

  const finishEvaluation = async (paramsFinish: {
    subId: string;
    finalDraft: string;
    hintsTotal: number;
    res: Awaited<ReturnType<typeof aiGateway.evaluateWritingFinal>>;
  }) => {
    if (!writingRepo || !vocabRepo || !activityRepo) return;

    const { subId, finalDraft, hintsTotal, res } = paramsFinish;
    const existingPatterns = (await errorRepo?.listPatterns()) ?? [];
    const existingKeys = new Set(existingPatterns.map((p) => p.patternKey));

    let preselectedCount = 0;
    const corrections = res.corrections.map((c) => {
      const skipEditorialInNatural =
        styleMode === 'NATURAL' &&
        c.category_code === 'REGISTER_PRAGMATICS' &&
        c.severity !== 'HIGH';
      const shouldPreselect =
        !skipEditorialInNatural &&
        preselectedCount < 3 &&
        (c.is_l1_spanish_transfer || c.severity === 'HIGH' || existingKeys.has(c.pattern_key));
      if (shouldPreselect) preselectedCount += 1;
      return {
        patternKey: c.pattern_key,
        categoryCode: c.category_code,
        titleEs: c.title_es,
        isL1SpanishTransfer: c.is_l1_spanish_transfer,
        severity: c.severity,
        originalSentenceEn: c.original_sentence_en,
        correctedSentenceEn: c.corrected_sentence_en,
        explanationEs: c.explanation_es,
        preselected: shouldPreselect,
      };
    });

    const validResolvedHintIds =
      hintsTotal > 0
        ? res.resolved_hint_ids.filter((id) => hints.some((h) => h.id === id))
        : [];
    const localStats = TextComplexityAnalyzer.analyze({
      text: finalDraft,
      errorsCount: corrections.length,
      hintsTotal,
      hintsResolved: validResolvedHintIds.length,
    });

    const durationSeconds = Math.min(
      1800,
      Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000)),
    );

    const savedEval = await writingRepo.saveEvaluation(
      {
        submissionId: subId,
        modelUsed: defaultModel,
        cleanStructuralVersion: res.clean_structural_version,
        nativeNaturalVersion: res.native_natural_version,
        naturalContrasts: res.natural_contrasts.map((n) => ({
          originalPhrase: n.original_phrase,
          naturalAlternative: n.natural_alternative,
          meaningEs: n.meaning_es,
          exampleSentenceEn: n.example_sentence_en,
        })),
        qualitativeNotes: {
          clarityEs: res.qualitative_notes.clarity_es,
          varietyEs: res.qualitative_notes.variety_es,
          flowEs: res.qualitative_notes.flow_es,
          naturalnessEs: res.qualitative_notes.naturalness_es,
        },
        nextFocusEs: res.next_focus_es,
        overallFeedbackEs: res.overall_feedback_es,
        achievementsEs: res.achievements_es,
        corrections,
        probationChecks: res.probation_checks.map((p) => ({
          patternKey: p.pattern_key,
          outcome: p.outcome,
          evidenceSnippet: p.evidence_snippet,
        })),
        resolvedHintIds: validResolvedHintIds,
        lexicalVarietyScore: localStats.lexicalVarietyScore,
        selfRepairRate: localStats.selfRepairRate,
        errorsPer100Words: localStats.errorsPer100Words,
      },
      durationSeconds,
    );

    // Only check patterns genuinely in PROBATION, and never log NOT_OBSERVED as a failed drill.
    if (errorRepo && res.probation_checks.length > 0) {
      const errModel = new ErrorMasteryModel();
      for (const ch of res.probation_checks) {
        const pat = existingPatterns.find(
          (p) => p.patternKey === ch.pattern_key && p.status === 'PROBATION',
        );
        if (!pat) continue;
        const updated = errModel.applyProbationOutcome(pat, ch.outcome);
        if (ch.outcome === 'NOT_OBSERVED') {
          if (updated.status !== pat.status) {
            await errorRepo.updatePatternStatus(pat.id, updated.status);
          }
          continue;
        }
        await errorRepo.saveDrillProgress(updated, {
          patternId: pat.id,
          stageAtAttempt: pat.stage,
          drillType: 'CLOZE',
          isCorrect: ch.outcome === 'CLEAN_USAGE',
          wasMinorTypo: false,
          elapsedMs: 0,
        });
      }
    }

    const usedTargets = VocabUsageMatcher.findUsedTargetWords(
      finalDraft,
      writingContext?.targetWords ?? [],
    );
    await vocabRepo.promoteWordsToProductive(usedTargets);

    const mins = Math.min(30, Math.max(1, Math.round(durationSeconds / 60)));
    await activityRepo.logActivity({
      activityDate: getLocalDateString(),
      planTaskId: 'plan_writing_output',
      module: 'WRITING',
      durationMinutes: mins,
    });

    clearAutosave();
    setActivatedWords(usedTargets);
    setHintsTotalForResults(hintsTotal > 0 ? hintsTotal : null);
    setSavedPatternKeysForSubmission([]);
    setIsViewingHistory(false);
    setEvaluation(savedEval);
    setSubmissionId(subId);
    setStep(3);
    void loadContext();
  };

  const submitStep1 = async () => {
    const trimmedDraft = draft1.trim();
    if (!profile || !writingRepo || countWords(trimmedDraft) < minWords) return;

    setLoadingAi(true);
    setErrorMsg(null);
    try {
      if (mode === 'quick') {
        // Call AI BEFORE inserting into DB so failed calls never leave orphan submissions.
        const res = await aiGateway.evaluateMicroOutput(trimmedDraft, profile.currentCefr, {
          promptTitle,
          styleMode,
          targetWords: writingContext?.targetWords.map((w) => w.word),
          topErrorReminders: writingContext?.topErrorReminders,
          probationPatterns: writingContext?.probationPatterns,
        });
        const sub = await writingRepo.createSubmission({
          submissionMode: 'QUICK',
          styleMode,
          topicFormat,
          promptTitle,
          userText: trimmedDraft,
          targetCefr: profile.currentCefr,
          status: 'DRAFT',
        });
        await finishEvaluation({
          subId: sub.id,
          finalDraft: trimmedDraft,
          hintsTotal: 0,
          res,
        });
      } else {
        const phase1 = await aiGateway.evaluateWritingPhase1(trimmedDraft, profile.currentCefr, {
          promptTitle,
          styleMode,
          targetWords: writingContext?.targetWords.map((w) => w.word),
          topErrorReminders: writingContext?.topErrorReminders,
          categoryHintDepth: writingContext?.categoryHintDepth,
        });
        const mappedHints: WritingHintItem[] = phase1.hints.map((h) => ({
          id: h.id,
          categoryCode: h.category_code,
          highlightedFragment: h.highlighted_fragment,
          hintEs: h.hint_es,
          suggestionType: h.suggestion_type,
        }));
        setHints(mappedHints);
        setEncouragementEs(phase1.encouragement_es);
        setDraft2(trimmedDraft);
        setSubmissionId(null);
        setStep(2);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo analizar tu texto.');
    } finally {
      setLoadingAi(false);
    }
  };

  const submitStep2 = async () => {
    const trimmedDraft1 = draft1.trim();
    const trimmedDraft2 = draft2.trim();
    if (!profile || !writingRepo || countWords(trimmedDraft2) < minDraft2Words) return;

    setLoadingAi(true);
    setErrorMsg(null);
    try {
      const res = await aiGateway.evaluateWritingFinal(
        trimmedDraft1,
        trimmedDraft2,
        profile.currentCefr,
        {
          promptTitle,
          styleMode,
          targetWords: writingContext?.targetWords.map((w) => w.word),
          topErrorReminders: writingContext?.topErrorReminders,
          previousHints: hints.map((h) => ({
            id: h.id,
            categoryCode: h.categoryCode,
            highlightedFragment: h.highlightedFragment,
            hintEs: h.hintEs,
          })),
          probationPatterns: writingContext?.probationPatterns,
        },
      );

      const sub = await writingRepo.createSubmission({
        submissionMode: 'GUIDED',
        styleMode,
        topicFormat,
        promptTitle,
        userText: trimmedDraft2,
        targetCefr: profile.currentCefr,
        status: 'PHASE_1_HINTS',
      });

      const resolvedCount = res.resolved_hint_ids.filter((id) =>
        hints.some((h) => h.id === id),
      ).length;

      await writingRepo.saveDraftRevision({
        submissionId: sub.id,
        revisionNumber: 1,
        draftText: trimmedDraft1,
        hints,
        resolvedHintsCount: 0,
      });
      await writingRepo.saveDraftRevision({
        submissionId: sub.id,
        revisionNumber: 2,
        draftText: trimmedDraft2,
        hints,
        resolvedHintsCount: resolvedCount,
      });

      await finishEvaluation({
        subId: sub.id,
        finalDraft: trimmedDraft2,
        hintsTotal: hints.length,
        res,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo completar la evaluación.');
    } finally {
      setLoadingAi(false);
    }
  };

  const openHistoryItem = async (submission: WritingSubmission, ev: WritingEvaluation) => {
    const savedKeys =
      (await errorRepo?.listSavedPatternKeysForSubmission?.(submission.id)) ?? [];
    setSavedPatternKeysForSubmission(savedKeys);
    setEvaluation(ev);
    setSubmissionId(submission.id);
    setActivatedWords([]);
    setHintsTotalForResults(null);
    setIsViewingHistory(true);
    setErrorMsg(null);
    setStep(3);
  };

  const closeHistoryResult = () => {
    setIsViewingHistory(false);
    setEvaluation(null);
    setSubmissionId(null);
    setSavedPatternKeysForSubmission([]);
    setStep(1);
  };

  const resetSession = () => {
    clearAutosave();
    setStep(1);
    setDraft1('');
    setDraft2('');
    setContextNote('');
    setHints([]);
    setHintsTotalForResults(null);
    setActivatedWords([]);
    setSavedPatternKeysForSubmission([]);
    setIsViewingHistory(false);
    setEncouragementEs('');
    setEvaluation(null);
    setSubmissionId(null);
    setErrorMsg(null);
    setPendingModeSwitch(null);
    setPromptIndex((prev) => getNextPromptIndex(topicFormat, prev));
    startTimeRef.current = Date.now();
    void loadContext();
  };

  return {
    mode,
    pendingModeSwitch,
    requestModeChange,
    confirmModeChange,
    cancelModeChange,
    styleMode,
    setStyleMode,
    topicFormat,
    selectTopicFormat,
    cyclePrompt,
    promptGuide,
    contextNote,
    setContextNote,
    minWords,
    minDraft2Words,
    step,
    setStep,
    draft1,
    setDraft1,
    draft2,
    setDraft2,
    hints,
    hintsTotalForResults,
    encouragementEs,
    submissionId,
    evaluation,
    activatedWords,
    savedPatternKeysForSubmission,
    isViewingHistory,
    writingContext,
    existingPatternKeys,
    patternKeysWithPacks,
    patternTitlesMap,
    historyList,
    loadingAi,
    errorMsg,
    submitStep1,
    submitStep2,
    openHistoryItem,
    closeHistoryResult,
    resetSession,
    refreshPatterns: loadContext,
  };
}
