import React from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DatabaseContext, type DatabaseContextValue } from '@/app/providers/DatabaseProvider';
import { ProfileContext, type ProfileContextValue } from '@/app/providers/ProfileProvider';
import { AudioContext, type AudioContextValue } from '@/app/providers/AudioProvider';
import { AiContext, type AiContextValue } from '@/app/providers/AiProvider';
import { QuotaMatrixOrchestrator } from '@/core/ai/QuotaMatrixOrchestrator';
import { MockAiGateway } from '@/infrastructure/ai/MockAiGateway';
import type { LearnerProfile } from '@/core/types/profile';
import type { SrsCard } from '@/core/types/srs';
import type { VocabWithExamples } from '@/core/types/vocab';
import type { WritingEvaluation } from '@/core/types/writing';
import { OnboardingWizard } from '@/features/home/components/OnboardingWizard';
import { VocabEditorModal } from '@/features/vocab-srs/components/VocabEditorModal';
import { SrsCardStage } from '@/features/vocab-srs/components/SrsCardStage';
import { WritingResultsStep } from '@/features/writing/components/WritingResultsStep';
import { AnalyticsView } from '@/features/analytics/components/AnalyticsView';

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
  updatedAt: '2026-12-20T10:00:00Z',
};

function renderWithMocks(ui: React.ReactNode) {
  const dbVal = {
    db: null,
    profileRepo: null,
    inboxRepo: {
      addCapture: async () => ({}),
      countPending: async () => 0,
      listPending: async () => [],
    } as never,
    vocabRepo: {
      createVocabWithCard: async () => ({ id: 'v1' }),
      listAllWithExamples: async () => [],
    } as never,
    cardRepo: {
      listAllCards: async () => [],
      listRecentReviewLogs: async () => [],
    } as never,
    errorRepo: {
      listPatterns: async () => [],
      listPacks: async () => new Map(),
    } as never,
    writingRepo: { listHistory: async () => [] } as never,
    activityRepo: { listLogs: async () => [] } as never,
    streakRepo: {
      getStreak: async () => ({
        id: 'streak_local',
        userId: 'user_local',
        currentStreak: 3,
        longestStreak: 5,
        lastActivityDate: '2026-12-20',
        availableFreezes: 1,
        isInGracePeriod: false,
        updatedAt: '2026-12-20T10:00:00Z',
      }),
    } as never,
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
    aiGateway: new MockAiGateway(),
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

describe('Simplified UI Flows & Human Copy Compliance', () => {
  it('renders offline 3-step OnboardingWizard without any AI placement exam', () => {
    renderWithMocks(<OnboardingWizard />);
    expect(screen.getByText(/Configuración rápida · 100% sin conexión/i)).toBeInTheDocument();
    expect(screen.getByText(/Tu nivel aproximado hoy/i)).toBeInTheDocument();
    expect(screen.queryByText(/examen/i)).not.toBeInTheDocument();
  });

  it('detects duplicate vocab in VocabEditorModal and offers adding new example sentence', () => {
    const existing: VocabWithExamples[] = [
      {
        id: 'v1',
        word: 'figure out',
        partOfSpeech: 'CHUNK',
        definitionEn: 'to solve',
        translationEs: 'descifrar',
        ipaGeneralAmerican: '',
        ipaReceivedPronunciation: null,
        cefrLevel: 'B1',
        masteryStatus: 'LEARNING',
        isIrregularVerb: false,
        irregularForms: null,
        isSeparablePhrasal: true,
        isFalseFriend: false,
        practicalNoteEs: null,
        collocations: [],
        grammarPattern: null,
        personalMnemonic: null,
        sourceOrigin: 'MANUAL',
        createdAt: '',
        examples: [],
      },
    ];

    renderWithMocks(
      <VocabEditorModal
        isOpen={true}
        onClose={() => {}}
        existingVault={existing}
        initialWord="figure out"
        initialSentence="I need to figure out this puzzle."
        onSaved={() => {}}
      />,
    );

    expect(screen.getByText(/Ya tienes “figure out”|Ya tienes "figure out"/i)).toBeInTheDocument();
    expect(screen.getByText(/Añadir esta nueva oración de ejemplo/i)).toBeInTheDocument();
  });

  it('renders clean SrsCardStage with 4 classic buttons and zero front IPA or timer', () => {
    const card: SrsCard = {
      id: 'c1',
      userId: 'user_local',
      targetType: 'VOCAB',
      targetId: 'v1',
      state: 'REVIEW',
      stability: 4,
      difficulty: 5,
      reps: 1,
      lapses: 0,
      consecutiveLapses: 0,
      isLeech: false,
      lastReviewedAt: null,
      scheduledFor: '2026-12-20T10:00:00Z',
      createdAt: '2026-12-10T10:00:00Z',
      preferredModality: 'CONTEXT',
      visualOk: false,
      audioOk: false,
      productionOk: false,
      isSuspended: false,
    };
    const vocab: VocabWithExamples = {
      id: 'v1',
      word: 'depend on',
      partOfSpeech: 'CHUNK',
      definitionEn: 'rely on',
      translationEs: 'depender de',
      ipaGeneralAmerican: '/dɪˈpɛnd ɒn/',
      ipaReceivedPronunciation: null,
      cefrLevel: 'B1',
      masteryStatus: 'LEARNING',
      isIrregularVerb: false,
      irregularForms: null,
      isSeparablePhrasal: null,
      isFalseFriend: false,
      practicalNoteEs: 'Siempre con "on".',
      collocations: [],
      grammarPattern: null,
      personalMnemonic: null,
      sourceOrigin: 'MANUAL',
      createdAt: '',
      examples: [
        {
          id: 'ex1',
          vocabId: 'v1',
          sentenceEn: 'It depends on you.',
          sentenceEs: 'Depende de ti.',
          clozeTarget: 'depends on',
          cefrLevel: 'B1',
          createdAt: '',
        },
      ],
    };

    renderWithMocks(
      <SrsCardStage
        entry={{ card, vocab, contextExample: vocab.examples[0], modality: 'CONTEXT', isIntradayRetry: false }}
        previewDays={{ 1: 1, 2: 2, 3: 4, 4: 8 }}
        onCheckCloze={() => true}
        onSubmitGrade={() => {}}
      />,
    );

    expect(screen.queryByText('/dɪˈpɛnd ɒn/')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText(/Mostrar respuesta/i));
    expect(screen.getByText(/Repetir/)).toBeInTheDocument();
    expect(screen.getByText(/Difícil/)).toBeInTheDocument();
    expect(screen.getByText(/Bueno/)).toBeInTheDocument();
    expect(screen.getByText(/Fácil/)).toBeInTheDocument();
  });

  it('renders qualitative WritingResultsStep with quota info, relapse notice, and no 0-5 scores or CEFR banner', () => {
    const evalObj: WritingEvaluation = {
      id: 'ev1',
      submissionId: 's1',
      modelUsed: 'gemini-3.8-flash',
      cleanStructuralVersion: 'Everything depends on your effort.',
      nativeNaturalVersion: 'It all comes down to your effort.',
      naturalContrasts: [],
      qualitativeNotes: {
        clarityEs: 'Se entiende con total claridad.',
        varietyEs: 'Vocabulario apropiado.',
        flowEs: 'Ideas bien enlazadas.',
        naturalnessEs: 'Muy cercano al habla diaria.',
      },
      nextFocusEs: 'Usa más expresiones cotidianas.',
      overallFeedbackEs: 'Muy claro.',
      achievementsEs: ['Mantuviste una estructura clara.'],
      corrections: [
        {
          patternKey: 'PREP_DEPEND_ON',
          categoryCode: 'L1_PREPOSITION_CALQUE',
          titleEs: 'Usar depend on',
          isL1SpanishTransfer: true,
          severity: 'HIGH',
          originalSentenceEn: 'Everything depends of your effort.',
          correctedSentenceEn: 'Everything depends on your effort.',
          explanationEs: 'En inglés se usa "on".',
          preselected: true,
        },
      ],
      probationChecks: [
        {
          patternKey: 'PREP_EXPLAIN_TO',
          outcome: 'RELAPSE',
          evidenceSnippet: 'explain me',
        },
      ],
      resolvedHintIds: [],
      lexicalVarietyScore: 2.4,
      selfRepairRate: null,
      errorsPer100Words: 5,
      evaluatedAt: '2026-12-20T10:00:00Z',
    };

    renderWithMocks(
      <WritingResultsStep
        evaluation={evalObj}
        submissionId="s1"
        existingPatternKeys={new Set()}
        patternTitlesMap={{ PREP_EXPLAIN_TO: 'Decir explain to me' }}
        onPracticeSpeaking={() => {}}
        onNewWriting={() => {}}
      />,
    );

    expect(screen.getByText(/Guardar y practicar \(1 nuevo · 1 consulta IA\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Siguiente foco:/i)).toBeInTheDocument();
    expect(screen.getByText(/Detectamos de nuevo/i)).toBeInTheDocument();
    expect(screen.queryByText(/Nivel Estimado CEFR/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Logros/i }));
    expect(screen.getByText('Se entiende con total claridad.')).toBeInTheDocument();
    expect(screen.queryByText('/ 5')).not.toBeInTheDocument();
  });

  it('renders 4 honest AnalyticsView sections with zero forbidden jargon', async () => {
    const { container } = renderWithMocks(<AnalyticsView />);
    expect(await screen.findByText('1. Constancia')).toBeInTheDocument();
    expect(screen.getByText('2. Vocabulario y recuerdo')).toBeInTheDocument();
    expect(screen.getByText('3. Errores frecuentes')).toBeInTheDocument();
    expect(screen.getByText('4. Evolución al escribir')).toBeInTheDocument();

    const text = container.textContent ?? '';
    for (const forbidden of [
      'FSRS',
      'BKT',
      'MTLD',
      'VAD',
      'DSP',
      'PTR',
      'MLR',
      'ZPD',
      'Socrático',
      'Leech',
      'Probation',
      'Interlengua',
      'Input i+1',
      'Automática',
    ]) {
      expect(text).not.toContain(forbidden);
    }
  });
});
