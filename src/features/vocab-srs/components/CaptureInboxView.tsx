import { useState } from 'react';
import { Inbox, Sparkles, Trash2 } from 'lucide-react';
import type { CaptureInboxItem, SourceOrigin } from '@/core/types/profile';
import type { VocabWithExamples } from '@/core/types/vocab';
import { useAiGateway, useDatabase } from '@/shared/hooks/useAppContexts';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { Badge } from '@/shared/ui/Badge';
import { EmptyState } from '@/shared/ui/EmptyState';
import { VocabEditorModal } from './VocabEditorModal';

const ORIGIN_LABELS_ES: Record<SourceOrigin, string> = {
  EXTERNAL: 'Externa',
  WRITING: 'Escritura',
  SPEAKING: 'Habla',
  MANUAL: 'Manual',
};

export interface CaptureInboxViewProps {
  pendingItems: CaptureInboxItem[];
  existingVault: VocabWithExamples[];
  onRefresh: () => void;
  onOpenAiSettings: () => void;
}

export function CaptureInboxView({
  pendingItems,
  existingVault,
  onRefresh,
  onOpenAiSettings,
}: CaptureInboxViewProps) {
  const { inboxRepo, vocabRepo } = useDatabase();
  const { aiGateway, hasActiveKey } = useAiGateway();

  const [manualDraftItem, setManualDraftItem] = useState<CaptureInboxItem | null>(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleBatchEnrich = async () => {
    if (!inboxRepo || !vocabRepo || pendingItems.length === 0) return;
    setBatchLoading(true);
    setErrorMsg(null);
    try {
      const batch = pendingItems.slice(0, 5);
      const res = await aiGateway.enrichInboxBatch(
        batch.map((b) => ({
          inboxId: b.id,
          rawExpression: b.rawExpression,
          sourceSentence: b.sourceSentence,
        })),
      );

      for (const entry of res.items) {
        const src = batch.find((b) => b.id === entry.inbox_id);
        const created = await vocabRepo.createVocabWithCard({
          word: entry.vocab.word,
          partOfSpeech: entry.vocab.part_of_speech,
          definitionEn: entry.vocab.definition_en,
          translationEs: entry.vocab.translation_es,
          ipaGeneralAmerican: entry.vocab.ipa_general_american,
          cefrLevel: entry.vocab.cefr_level,
          isIrregularVerb: entry.vocab.is_irregular_verb,
          irregularForms: entry.vocab.irregular_forms,
          isSeparablePhrasal: entry.vocab.is_separable_phrasal,
          isFalseFriend: entry.vocab.is_false_friend,
          practicalNoteEs: entry.vocab.practical_note_es,
          collocations: entry.vocab.collocations,
          grammarPattern: entry.vocab.grammar_pattern,
          sourceOrigin: src?.sourceOrigin ?? 'MANUAL',
          examples: [
            {
              sentenceEn: entry.vocab.primary_example.sentence_en,
              sentenceEs: entry.vocab.primary_example.sentence_es,
              clozeTarget: entry.vocab.primary_example.cloze_target,
              cefrLevel: entry.vocab.cefr_level,
            },
          ],
        });
        await inboxRepo.markProcessed(entry.inbox_id, created.id);
      }

      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo procesar la bandeja.');
    } finally {
      setBatchLoading(false);
    }
  };

  const handleDiscard = async (id: string) => {
    if (!inboxRepo) return;
    await inboxRepo.discard(id);
    onRefresh();
  };

  return (
    <div className="space-y-4">
      {errorMsg && (
        <Card className="border-[#EF4444]/40 dark:border-rose-400/30 bg-[#FEE2E2]/50 dark:bg-rose-500/12 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] text-[#B91C1C] dark:text-rose-300">{errorMsg}</span>
          <Button size="sm" variant="secondary" onClick={onOpenAiSettings}>
            Ir a Modelos de IA
          </Button>
        </Card>
      )}

      {pendingItems.length === 0 ? (
        <EmptyState
          icon={<Inbox className="w-5 h-5" strokeWidth={1.5} />}
          title="Tu bandeja está limpia"
          description="Usa Captura rápida (Ctrl+Shift+K) desde cualquier lugar cuando escuches o leas una expresión nueva."
        />
      ) : (
        <Card padding="none">
          <div className="px-5 py-3.5 border-b border-[#E5E8EF] dark:border-[#242C3D] flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13.5px] font-semibold tabular-nums">
              {pendingItems.length} frase{pendingItems.length === 1 ? '' : 's'} esperando pasar a tu vocabulario
            </span>
            {hasActiveKey && (
              <Button
                size="sm"
                loading={batchLoading}
                onClick={() => void handleBatchEnrich()}
                iconLeft={<Sparkles className="w-3.5 h-3.5" />}
              >
                Completar lote con IA (hasta 5)
              </Button>
            )}
          </div>

          <div className="divide-y divide-[#E5E8EF] dark:divide-[#242C3D]">
            {pendingItems.map((item) => (
              <div
                key={item.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      {item.rawExpression}
                    </span>
                    <Badge tone="neutral">{ORIGIN_LABELS_ES[item.sourceOrigin]}</Badge>
                  </div>
                  {item.sourceSentence && (
                    <p className="text-[12.5px] text-[#4B5563] dark:text-[#CBD5E1] truncate max-w-xl">
                      “{item.sourceSentence}”
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setManualDraftItem(item)}
                  >
                    Añadir a vocabulario
                  </Button>
                  <button
                    type="button"
                    aria-label="Descartar captura"
                    onClick={() => void handleDiscard(item.id)}
                    className="p-2 rounded-[8px] text-[#94A3B8] hover:text-[#EF4444] hover:bg-[#FEE2E2]/50 dark:hover:bg-rose-500/15 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {manualDraftItem && (
        <VocabEditorModal
          isOpen={true}
          onClose={() => setManualDraftItem(null)}
          existingVault={existingVault}
          initialWord={manualDraftItem.rawExpression}
          initialSentence={manualDraftItem.sourceSentence ?? ''}
          initialOrigin={manualDraftItem.sourceOrigin}
          onSaved={async (vocabId) => {
            await inboxRepo?.markProcessed(manualDraftItem.id, vocabId);
            setManualDraftItem(null);
            onRefresh();
          }}
          onOpenAiSettings={onOpenAiSettings}
        />
      )}
    </div>
  );
}
