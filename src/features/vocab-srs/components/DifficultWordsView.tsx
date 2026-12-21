import { useState } from 'react';
import { CheckCircle2, RotateCcw, Volume2 } from 'lucide-react';
import type { SrsCard } from '@/core/types/srs';
import type { VocabWithExamples } from '@/core/types/vocab';
import { useAudio, useDatabase } from '@/shared/hooks/useAppContexts';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { Badge } from '@/shared/ui/Badge';
import { EmptyState } from '@/shared/ui/EmptyState';

export interface DifficultWordsViewProps {
  cards: SrsCard[];
  vocabList: VocabWithExamples[];
  onChanged: () => void;
}

export function DifficultWordsView({
  cards,
  vocabList,
  onChanged,
}: DifficultWordsViewProps) {
  const { cardRepo, vocabRepo } = useDatabase();
  const { speak } = useAudio();
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [mnemonicDraft, setMnemonicDraft] = useState('');

  const vocabMap = new Map(vocabList.map((v) => [v.id, v]));
  const difficultCards = cards.filter((c) => c.isLeech && !c.isSuspended);

  if (difficultCards.length === 0) {
    return (
      <EmptyState
        icon={<CheckCircle2 className="w-5 h-5" strokeWidth={1.5} />}
        title="Sin palabras difíciles por ahora"
        description="Si alguna expresión te cuesta varios repasos seguidos, aparecerá aquí para que añadas una nota personal, la reinicies o la archives."
      />
    );
  }

  const handleSaveMnemonic = async (vocabId: string) => {
    if (!vocabRepo) return;
    await vocabRepo.updateVocabMnemonicAndNote(vocabId, {
      personalMnemonic: mnemonicDraft.trim() || null,
    });
    setEditingNoteId(null);
    onChanged();
  };

  return (
    <div className="space-y-4">
      {difficultCards.map((card) => {
        const vocab = vocabMap.get(card.targetId);
        if (!vocab) return null;
        const sentence = vocab.examples[0]?.sentenceEn ?? vocab.word;

        return (
          <Card key={card.id} className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-[16px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                    {vocab.word}
                  </h3>
                  <Badge tone="warning">Palabra difícil</Badge>
                </div>
                <p className="text-[13.5px] text-[#4B5563] dark:text-[#94A3B8]">
                  {vocab.translationEs}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void speak(sentence, 1.0)}
                  iconLeft={<Volume2 className="w-3.5 h-3.5" strokeWidth={1.5} />}
                >
                  1.0x
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void speak(sentence, 0.75)}
                >
                  0.75x
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    await cardRepo?.resetLeechCard(card.id);
                    onChanged();
                  }}
                  iconLeft={<RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />}
                >
                  Reiniciar
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await cardRepo?.setSuspended(card.id, true);
                    onChanged();
                  }}
                >
                  Archivar
                </Button>
              </div>
            </div>

            <div className="p-3.5 rounded-[8px] bg-[#F8F9FB] dark:bg-[#1C2230] border border-[#E5E8EF] dark:border-[#242C3D] space-y-2">
              {vocab.examples[0] && (
                <p className="text-[13px] text-[#4B5563] dark:text-[#CBD5E1]">
                  “{vocab.examples[0].sentenceEn}”
                </p>
              )}

              {editingNoteId === vocab.id ? (
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={mnemonicDraft}
                    onChange={(e) => setMnemonicDraft(e.target.value)}
                    placeholder="Escribe una pista personal o situación real..."
                    className="flex-1 h-8.5 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#2E374D] bg-white dark:bg-[#151A25] text-[13px] text-[#111827] dark:text-[#F1F5F9]"
                  />
                  <Button size="sm" onClick={() => void handleSaveMnemonic(vocab.id)}>
                    Guardar
                  </Button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[12.5px] text-[#4B5563] dark:text-[#CBD5E1]">
                    {vocab.personalMnemonic
                      ? `Tu nota: ${vocab.personalMnemonic}`
                      : 'Añade una nota o frase personal para recordarla mejor.'}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditingNoteId(vocab.id);
                      setMnemonicDraft(vocab.personalMnemonic ?? '');
                    }}
                  >
                    Editar nota
                  </Button>
                </div>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
