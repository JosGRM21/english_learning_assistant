import { useState } from 'react';
import { History } from 'lucide-react';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { Badge } from '@/shared/ui/Badge';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { Drawer } from '@/shared/ui/Drawer';
import { useWritingSession } from '../hooks/useWritingSession';
import { WritingComposerStep } from './WritingComposerStep';
import { WritingHintsStep } from './WritingHintsStep';
import { WritingResultsStep } from './WritingResultsStep';

export interface WritingStudioViewProps {
  initialPromptText?: string;
  initialPromptTitle?: string;
  onPracticeSpeaking: (text: string) => void;
  onOpenAiSettings: () => void;
  onBadgesChanged?: () => void;
}

export function WritingStudioView({
  initialPromptText,
  initialPromptTitle,
  onPracticeSpeaking,
  onOpenAiSettings,
  onBadgesChanged,
}: WritingStudioViewProps) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const session = useWritingSession({
    initialPromptText,
    initialPromptTitle,
  });

  if (session.step === 3 && session.evaluation && session.submissionId) {
    return (
      <WritingResultsStep
        evaluation={session.evaluation}
        submissionId={session.submissionId}
        existingPatternKeys={session.existingPatternKeys}
        patternKeysWithPacks={session.patternKeysWithPacks}
        savedPatternKeysForSubmission={session.savedPatternKeysForSubmission}
        patternTitlesMap={session.patternTitlesMap}
        activatedWords={session.activatedWords}
        hintsTotal={session.hintsTotalForResults}
        isViewingHistory={session.isViewingHistory}
        onBackFromHistory={session.closeHistoryResult}
        onPracticeSpeaking={onPracticeSpeaking}
        onNewWriting={session.resetSession}
        onSavedToInbox={onBadgesChanged}
        onPatternsChanged={() => void session.refreshPatterns()}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          value={session.mode}
          onChange={session.requestModeChange}
          options={[
            { value: 'quick', label: 'Práctica rápida (5 min)' },
            { value: 'guided', label: 'Escritura guiada en 3 pasos (15 min)' },
          ]}
        />

        <Button
          size="sm"
          variant="secondary"
          onClick={() => setHistoryOpen(true)}
          iconLeft={<History className="w-3.5 h-3.5" strokeWidth={1.5} />}
        >
          Historial
        </Button>
      </div>

      {session.pendingModeSwitch && (
        <Card className="border-[#F59E0B]/40 bg-[#FFFBEB]/70 dark:bg-amber-500/12 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] text-[#92400E] dark:text-amber-200">
            Si cambias de modalidad ahora, perderás las pistas generadas para este borrador.
          </span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={session.cancelModeChange}>
              Cancelar
            </Button>
            <Button size="sm" variant="secondary" onClick={session.confirmModeChange}>
              Cambiar de todos modos
            </Button>
          </div>
        </Card>
      )}

      {session.errorMsg && (
        <Card className="border-[#EF4444]/40 dark:border-rose-400/30 bg-[#FEE2E2]/50 dark:bg-rose-500/12 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] text-[#B91C1C] dark:text-rose-300">{session.errorMsg}</span>
          <Button size="sm" variant="secondary" onClick={onOpenAiSettings}>
            Ir a Modelos de IA
          </Button>
        </Card>
      )}

      {session.step === 1 && (
        <WritingComposerStep
          mode={session.mode}
          styleMode={session.styleMode}
          onStyleModeChange={session.setStyleMode}
          topicFormat={session.topicFormat}
          onTopicFormatChange={session.selectTopicFormat}
          onCyclePrompt={session.cyclePrompt}
          promptGuide={session.promptGuide}
          contextNote={session.contextNote}
          onContextNoteChange={session.setContextNote}
          minWords={session.minWords}
          draft1={session.draft1}
          onDraft1Change={session.setDraft1}
          writingContext={session.writingContext}
          loadingAi={session.loadingAi}
          onSubmit={() => void session.submitStep1()}
        />
      )}

      {session.step === 2 && (
        <WritingHintsStep
          draft1={session.draft1}
          encouragementEs={session.encouragementEs}
          hints={session.hints}
          draft2={session.draft2}
          onDraft2Change={session.setDraft2}
          minWords={session.minDraft2Words}
          loadingAi={session.loadingAi}
          onBack={() => session.setStep(1)}
          onSubmit={() => void session.submitStep2()}
        />
      )}

      <Drawer
        isOpen={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Tus textos recientes"
        subtitle="Revisa tus escritos anteriores."
      >
        <div className="space-y-3">
          {session.historyList.length === 0 ? (
            <p className="text-[13px] text-[#94A3B8]">Aún no hay textos guardados.</p>
          ) : (
            session.historyList.map(({ submission, evaluation: ev }) => (
              <Card key={submission.id} padding="sm" className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[12px] text-[#94A3B8] tabular-nums">
                  <div className="flex items-center gap-1.5">
                    <span>{submission.submittedAt.slice(0, 10)}</span>
                    <Badge tone="neutral">
                      {submission.submissionMode === 'GUIDED' ? 'Guiada' : 'Rápida'}
                    </Badge>
                  </div>
                  <span>{submission.wordCount} palabras</span>
                </div>
                {submission.promptTitle && (
                  <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] line-clamp-1">
                    {submission.promptTitle}
                  </p>
                )}
                <p className="text-[13px] line-clamp-3">{submission.userText}</p>
                {ev && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      void session.openHistoryItem(submission, ev);
                      setHistoryOpen(false);
                    }}
                  >
                    Ver resultado
                  </Button>
                )}
              </Card>
            ))
          )}
        </div>
      </Drawer>
    </div>
  );
}
