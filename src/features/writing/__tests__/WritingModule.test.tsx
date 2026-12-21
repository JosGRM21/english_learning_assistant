import React from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DatabaseContext, type DatabaseContextValue } from '@/app/providers/DatabaseProvider';
import { ProfileContext, type ProfileContextValue } from '@/app/providers/ProfileProvider';
import { AudioContext, type AudioContextValue } from '@/app/providers/AudioProvider';
import { AiContext, type AiContextValue } from '@/app/providers/AiProvider';
import { QuotaMatrixOrchestrator } from '@/core/ai/QuotaMatrixOrchestrator';
import { MockAiGateway } from '@/infrastructure/ai/MockAiGateway';
import type { LearnerProfile } from '@/core/types/profile';
import type { WritingEvaluation } from '@/core/types/writing';
import {
  buildPromptTitle,
  getNextPromptIndex,
  isValidTopicFormat,
  WRITING_FORMAT_MAP,
} from '../constants/writingPrompts';
import { WritingComposerStep } from '../components/WritingComposerStep';
import { WritingHintsStep } from '../components/WritingHintsStep';
import { WritingResultsStep } from '../components/WritingResultsStep';
import { computeSentenceDiff } from '../utils/sentenceDiff';

const MOCK_PROFILE: LearnerProfile = {
  id: 'user_local',
  currentCefr: 'B1',
  targetCefr: 'C1',
  dailyBudgetMinutes: 45,
  weekendBudgetMinutes: 60,
  minimumViableMinutes: 15,
  accentPreference: 'US',
  immersionDefinitionsEnabled: false,
  learningFocus: 'CONVERSATION',
  srsNewCardsCap: 10,
  srsDailyReviewCap: 60,
  onboardingCompleted: true,
  updatedAt: '2026-12-21T10:00:00Z',
};

function renderWithProviders(
  ui: React.ReactNode,
  overrides?: {
    errorRepo?: Partial<DatabaseContextValue['errorRepo']>;
    aiGateway?: MockAiGateway;
  },
) {
  const dbVal = {
    db: null,
    profileRepo: null,
    inboxRepo: {
      addCapture: async () => ({}),
    } as never,
    vocabRepo: {
      listAllWithExamples: async () => [],
    } as never,
    cardRepo: {} as never,
    errorRepo: {
      listPatterns: async () => [],
      listPacks: async () => new Map(),
      findByPatternKey: async () => null,
      upsertPatternFromEvidence: vi.fn(async (input: { patternKey: string; categoryCode: string; titleEs: string; isL1SpanishTransfer: boolean; severity: string }) => ({
        pattern: {
          id: `id_${input.patternKey}`,
          patternKey: input.patternKey,
          categoryCode: input.categoryCode,
          titleEs: input.titleEs,
          isL1SpanishTransfer: input.isL1SpanishTransfer,
          severity: input.severity,
        },
        isNewPattern: true,
      })),
      savePatternPack: vi.fn(async () => {}),
      ...overrides?.errorRepo,
    } as never,
    writingRepo: { listHistory: async () => [] } as never,
    activityRepo: { listLogs: async () => [] } as never,
    streakRepo: {} as never,
    notificationRepo: null,
    appSettingsRepo: null,
    isReady: true,
    error: null,
    retry: () => {},
  } as unknown as DatabaseContextValue;

  const profVal: ProfileContextValue = {
    profile: MOCK_PROFILE,
    isMinimumViableDay: false,
    setMinimumViableDay: () => {},
    updateProfile: async () => MOCK_PROFILE,
    refreshProfile: async () => {},
    isLoading: false,
  };

  const audioVal: AudioContextValue = {
    audioService: {} as never,
    speak: async () => {},
    prefetch: async () => {},
    stop: () => {},
  };

  const orch = new QuotaMatrixOrchestrator();
  const aiVal: AiContextValue = {
    aiGateway: overrides?.aiGateway ?? new MockAiGateway(),
    orchestrator: orch,
    defaultModel: 'gemini-3.8-flash',
    modelCatalog: orch.getModelCatalog(),
    hasActiveKey: true,
    setDefaultModel: () => {},
    setModelCatalog: () => {},
  };

  return render(
    <DatabaseContext.Provider value={dbVal}>
      <ProfileContext.Provider value={profVal}>
        <AudioContext.Provider value={audioVal}>
          <AiContext.Provider value={aiVal}>{ui}</AiContext.Provider>
        </AudioContext.Provider>
      </ProfileContext.Provider>
    </DatabaseContext.Provider>,
  );
}

function makeEvaluation(overrides?: Partial<WritingEvaluation>): WritingEvaluation {
  return {
    id: 'ev1',
    submissionId: 'sub1',
    modelUsed: 'gemini-3.8-flash',
    cleanStructuralVersion: 'Everything depends on your effort.',
    nativeNaturalVersion: 'It all comes down to your effort.',
    naturalContrasts: [],
    qualitativeNotes: {
      clarityEs: 'Se entiende bien.',
      varietyEs: 'Buen vocabulario.',
      flowEs: 'Fluido.',
      naturalnessEs: 'Muy natural.',
    },
    nextFocusEs: 'Sigue practicando.',
    overallFeedbackEs: 'Buen trabajo.',
    achievementsEs: ['Idea clara.'],
    corrections: [
      {
        patternKey: 'PREP_DEPEND_ON',
        categoryCode: 'L1_PREPOSITION_CALQUE',
        titleEs: 'Usar depend on',
        isL1SpanishTransfer: true,
        severity: 'HIGH',
        originalSentenceEn: 'Depends of you.',
        correctedSentenceEn: 'Depends on you.',
        explanationEs: 'Se usa on.',
        preselected: true,
      },
    ],
    probationChecks: [],
    resolvedHintIds: [],
    lexicalVarietyScore: 2.5,
    selfRepairRate: null,
    errorsPer100Words: 5,
    evaluatedAt: '2026-12-21T10:00:00Z',
    ...overrides,
  };
}

describe('Writing module prompts and helpers', () => {
  it('rotates prompt indices and keeps FREE at 0', () => {
    const total = WRITING_FORMAT_MAP.EXTERNAL_REACTION.promptsEs.length;
    expect(getNextPromptIndex('EXTERNAL_REACTION', 0)).toBe(1);
    expect(getNextPromptIndex('EXTERNAL_REACTION', total - 1)).toBe(0);
    expect(getNextPromptIndex('FREE', 0)).toBe(0);
    expect(isValidTopicFormat('EXTERNAL_REACTION')).toBe(true);
    expect(isValidTopicFormat('INVALID')).toBe(false);
  });

  it('builds promptTitle combining optional context note and guide', () => {
    const guide = WRITING_FORMAT_MAP.EXTERNAL_REACTION.promptsEs[0];
    expect(buildPromptTitle('EXTERNAL_REACTION', 0, '')).toBe(guide);
    expect(buildPromptTitle('EXTERNAL_REACTION', 0, 'Breaking Bad S02E05')).toBe(
      `Breaking Bad S02E05 — ${guide}`,
    );
  });
});

describe('WritingComposerStep', () => {
  it('shows style tabs, format select, and single editable prompt for guided formats', () => {
    render(
      <WritingComposerStep
        mode="quick"
        styleMode="NATURAL"
        onStyleModeChange={() => {}}
        topicFormat="EXTERNAL_REACTION"
        onTopicFormatChange={() => {}}
        onCyclePrompt={() => {}}
        promptGuide={WRITING_FORMAT_MAP.EXTERNAL_REACTION.promptsEs[0]}
        contextNote=""
        onContextNoteChange={() => {}}
        minWords={20}
        draft1="Too short"
        onDraft1Change={() => {}}
        writingContext={null}
        loadingAi={false}
        onSubmit={() => {}}
      />,
    );

    expect(screen.getByRole('tab', { name: 'Natural' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Formal' })).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByLabelText('Formato del tema')).toHaveValue('EXTERNAL_REACTION');
    const promptInput = screen.getByLabelText('Tema editable') as HTMLTextAreaElement;
    expect(promptInput.value).toBe(WRITING_FORMAT_MAP.EXTERNAL_REACTION.promptsEs[0]);
    expect(screen.getByText('Otro tema')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ver resultados/i })).toBeDisabled();
  });

  it('shows only optional title input without redundant prompt text in FREE format', () => {
    render(
      <WritingComposerStep
        mode="quick"
        styleMode="NATURAL"
        onStyleModeChange={() => {}}
        topicFormat="FREE"
        onTopicFormatChange={() => {}}
        onCyclePrompt={() => {}}
        promptGuide={WRITING_FORMAT_MAP.FREE.promptsEs[0]}
        contextNote=""
        onContextNoteChange={() => {}}
        minWords={20}
        draft1=""
        onDraft1Change={() => {}}
        writingContext={null}
        loadingAi={false}
        onSubmit={() => {}}
      />,
    );

    expect(screen.getByLabelText('Título opcional')).toBeInTheDocument();
    expect(screen.queryByText(WRITING_FORMAT_MAP.FREE.promptsEs[0])).not.toBeInTheDocument();
    expect(screen.queryByText('Otro tema')).not.toBeInTheDocument();
  });
});

describe('WritingHintsStep', () => {
  it('shows empty-hints reassurance and validates Draft 2 minWords', () => {
    render(
      <WritingHintsStep
        draft1="A clean short paragraph written in English with enough words."
        encouragementEs="Muy bien."
        hints={[]}
        draft2="Too short"
        onDraft2Change={() => {}}
        minWords={15}
        loadingAi={false}
        onBack={() => {}}
        onSubmit={() => {}}
      />,
    );

    expect(screen.getByText(/No detectamos errores clave en este borrador/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Evaluar versión final/i })).toBeDisabled();
  });
});

describe('WritingResultsStep fixes', () => {
  it('counts missing pack on existing pattern as 1 AI call and shows badge', () => {
    renderWithProviders(
      <WritingResultsStep
        evaluation={makeEvaluation()}
        submissionId="sub1"
        existingPatternKeys={new Set(['PREP_DEPEND_ON'])}
        patternKeysWithPacks={new Set()}
        onPracticeSpeaking={() => {}}
        onNewWriting={() => {}}
      />,
    );

    expect(screen.getByText('Falta pack · 1 IA')).toBeInTheDocument();
    expect(screen.getByText(/1 nuevo · 1 consulta IA/i)).toBeInTheDocument();
  });

  it('locks corrections already saved for the submission when reopening from history', () => {
    renderWithProviders(
      <WritingResultsStep
        evaluation={makeEvaluation()}
        submissionId="sub1"
        savedPatternKeysForSubmission={['PREP_DEPEND_ON']}
        isViewingHistory={true}
        onBackFromHistory={() => {}}
        onPracticeSpeaking={() => {}}
        onNewWriting={() => {}}
      />,
    );

    expect(screen.getByText('Guardado')).toBeInTheDocument();
    expect(screen.getByText('Texto del historial')).toBeInTheDocument();
    expect(screen.getByRole('checkbox')).toBeDisabled();
    expect(screen.getByRole('button', { name: /Guardados para practicar/i })).toBeDisabled();
  });

  it('displays self-repair summary and activated vocabulary badges', () => {
    renderWithProviders(
      <WritingResultsStep
        evaluation={makeEvaluation({ resolvedHintIds: ['h1'], selfRepairRate: 50 })}
        submissionId="sub1"
        hintsTotal={2}
        activatedWords={['figure out', 'look forward to']}
        onPracticeSpeaking={() => {}}
        onNewWriting={() => {}}
      />,
    );

    expect(screen.getByText(/Resolviste por tu cuenta/i)).toBeInTheDocument();
    expect(screen.getByText('figure out')).toBeInTheDocument();
    expect(screen.getByText('look forward to')).toBeInTheDocument();
  });

  it('does not double-upsert when retrying a failed pack generation', async () => {
    const upsertSpy = vi.fn(async () => ({
      pattern: {
        id: 'id_PREP_DEPEND_ON',
        patternKey: 'PREP_DEPEND_ON',
        categoryCode: 'L1_PREPOSITION_CALQUE',
        titleEs: 'Usar depend on',
        isL1SpanishTransfer: true,
        severity: 'HIGH',
      },
      isNewPattern: true,
    }));
    const gateway = new MockAiGateway();
    const packSpy = vi
      .spyOn(gateway, 'generateErrorPatternPack')
      .mockRejectedValueOnce(new Error('quota'))
      .mockResolvedValueOnce({
        contrastive_rule_es: 'Regla clara.',
        anchor_examples: ['It depends on you.', 'It depends on time.'],
        contrast_drills: [
          {
            natural_sentence_en: 'It depends on the weather.',
            l1_trap_sentence_en: 'It depends of the weather.',
            focus_span: 'depends on',
            why_natural_es: 'Con on.',
          },
          {
            natural_sentence_en: 'It depends on us.',
            l1_trap_sentence_en: 'It depends of us.',
            focus_span: 'depends on',
            why_natural_es: 'Con on.',
          },
        ],
        variable_cloze_drills: [
          {
            sentence_with_blank: 'It [ ____ ] you.',
            expected_answer: 'depends on',
            accepted_variants: [],
            hint_es: 'depende de',
            full_sentence_en: 'It depends on you.',
          },
          {
            sentence_with_blank: 'We [ ____ ] him.',
            expected_answer: 'depend on',
            accepted_variants: [],
            hint_es: 'dependemos de',
            full_sentence_en: 'We depend on him.',
          },
        ],
      });

    renderWithProviders(
      <WritingResultsStep
        evaluation={makeEvaluation()}
        submissionId="sub1"
        onPracticeSpeaking={() => {}}
        onNewWriting={() => {}}
      />,
      {
        errorRepo: {
          upsertPatternFromEvidence: upsertSpy as never,
          findByPatternKey: async () =>
            ({
              id: 'id_PREP_DEPEND_ON',
              patternKey: 'PREP_DEPEND_ON',
              categoryCode: 'L1_PREPOSITION_CALQUE',
              titleEs: 'Usar depend on',
              isL1SpanishTransfer: true,
              severity: 'HIGH',
            }) as never,
        },
        aiGateway: gateway,
      },
    );

    fireEvent.click(screen.getByRole('button', { name: /Guardar y practicar/i }));
    const retryBtn = await screen.findByRole('button', { name: /Reintentar ejercicios \(1\)/i });
    expect(upsertSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(retryBtn);
    await waitFor(() => expect(packSpy).toHaveBeenCalledTimes(2));
    // Must NOT upsert again on retry!
    expect(upsertSpy).toHaveBeenCalledTimes(1);
  });

  it('renders natural contrasts clearly with example sentence and audio buttons', () => {
    renderWithProviders(
      <WritingResultsStep
        evaluation={makeEvaluation({
          naturalContrasts: [
            {
              originalPhrase: 'very interesting',
              naturalAlternative: 'super interesting',
              meaningEs: 'Para enfatizar de forma más coloquial al hablar.',
              exampleSentenceEn: 'The last episode was super interesting.',
            },
          ],
        })}
        submissionId="sub1"
        onPracticeSpeaking={() => {}}
        onNewWriting={() => {}}
      />,
    );

    expect(screen.getByRole('button', { name: /Escuchar frase correcta/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Más natural/i }));
    expect(screen.getByText('very interesting')).toBeInTheDocument();
    expect(screen.getByText('super interesting')).toBeInTheDocument();
    expect(
      screen.getByText('Para enfatizar de forma más coloquial al hablar.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/The last episode was super interesting\./i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Escuchar expresión natural/i })).toBeInTheDocument();
  });

  it('highlights only changed tokens in computeSentenceDiff', () => {
    const diff1 = computeSentenceDiff(
      'The story was very interesting, but the ending depends of what happens.',
      'The story was very interesting, but the ending depends on what happens.',
    );
    expect(diff1.originalParts.filter((p) => p.changed).map((p) => p.text)).toEqual(['of']);
    expect(diff1.correctedParts.filter((p) => p.changed).map((p) => p.text)).toEqual(['on']);
    expect(diff1.originalParts.map((p) => p.text).join('')).toBe(
      'The story was very interesting, but the ending depends of what happens.',
    );

    const diff2 = computeSentenceDiff(
      'I will recommend it to all my friends, specially the ones who likes mystery.',
      'I will recommend it to all my friends, specially the ones who like mystery.',
    );
    expect(diff2.originalParts.filter((p) => p.changed).map((p) => p.text)).toEqual(['likes']);
    expect(diff2.correctedParts.filter((p) => p.changed).map((p) => p.text)).toEqual(['like']);
  });
});
