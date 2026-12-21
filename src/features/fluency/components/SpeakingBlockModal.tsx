import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useAiGateway, useDatabase } from '@/shared/hooks/useAppContexts';
import { Modal } from '@/shared/ui/Modal';
import { Button } from '@/shared/ui/Button';

export interface SpeakingBlockModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SpeakingBlockModal({ isOpen, onClose }: SpeakingBlockModalProps) {
  const { inboxRepo } = useDatabase();
  const { aiGateway, hasActiveKey } = useAiGateway();

  const [spanishIdea, setSpanishIdea] = useState('');
  const [resolved, setResolved] = useState<{ natural: string; example: string } | null>(null);
  const [loading, setLoading] = useState(false);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="¿Qué idea quisiste decir y te costó?"
      subtitle="Guárdala directo o pide cómo se dice de forma natural."
      maxWidthClass="max-w-md"
    >
      <div className="space-y-3.5">
        <input
          type="text"
          value={spanishIdea}
          onChange={(e) => setSpanishIdea(e.target.value)}
          placeholder="Ej. 'ponerlo en práctica', 'me dio pena decirlo'..."
          className="w-full h-9.5 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#252B3B] bg-[#F8F9FB] dark:bg-[#131620] text-[13.5px]"
        />

        <div className="flex flex-wrap gap-2">
          {hasActiveKey && (
            <Button
              size="sm"
              loading={loading}
              disabled={!spanishIdea.trim()}
              onClick={async () => {
                setLoading(true);
                try {
                  const res = await aiGateway.resolveSpeakingBlock(spanishIdea.trim());
                  setResolved({
                    natural: res.natural_expression,
                    example: res.example_sentence_en,
                  });
                } finally {
                  setLoading(false);
                }
              }}
              iconLeft={<Sparkles className="w-3.5 h-3.5" />}
            >
              Cómo se dice natural
            </Button>
          )}
          <Button
            size="sm"
            variant="secondary"
            disabled={!spanishIdea.trim() || !inboxRepo}
            onClick={async () => {
              await inboxRepo?.addCapture({
                rawExpression: resolved?.natural ?? spanishIdea.trim(),
                sourceSentence: resolved?.example ?? null,
                sourceOrigin: 'SPEAKING',
              });
              setSpanishIdea('');
              setResolved(null);
              onClose();
            }}
          >
            Enviar a mi bandeja
          </Button>
        </div>

        {resolved && (
          <div className="p-3 rounded-[8px] bg-[#EEF2FF] dark:bg-indigo-500/15 border border-transparent dark:border-indigo-400/25 text-[13px] space-y-1">
            <div className="font-semibold text-[#4F46E5] dark:text-indigo-300">{resolved.natural}</div>
            <div className="text-[#111827] dark:text-[#F1F5F9]">{resolved.example}</div>
          </div>
        )}
      </div>
    </Modal>
  );
}
