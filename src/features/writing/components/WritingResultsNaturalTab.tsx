import { ArrowRight, BookmarkPlus, Check, Volume2 } from 'lucide-react';
import type { WritingNaturalContrast } from '@/core/types/writing';
import { Button } from '@/shared/ui/Button';

function isMeaningfulExample(example: string, phrase: string): boolean {
  const normEx = example.trim().toLowerCase().replace(/[.!?]+$/, '');
  const normPhrase = phrase.trim().toLowerCase().replace(/[.!?]+$/, '');
  return normEx.length > 0 && normEx !== normPhrase;
}

export interface WritingResultsNaturalTabProps {
  naturalContrasts: WritingNaturalContrast[];
  savedContrasts: Set<number>;
  onSaveToInbox: (idx: number) => void;
  onSpeak: (text: string) => void;
}

export function WritingResultsNaturalTab({
  naturalContrasts,
  savedContrasts,
  onSaveToInbox,
  onSpeak,
}: WritingResultsNaturalTabProps) {
  return (
    <div className="space-y-2">
      {naturalContrasts.length > 0 ? (
        <div className="divide-y divide-[#E5E8EF]/90 dark:divide-[#222A3A]">
          {naturalContrasts.map((nc, idx) => {
            const isSaved = savedContrasts.has(idx);
            const showExample = isMeaningfulExample(nc.exampleSentenceEn, nc.naturalAlternative);

            return (
              <div key={idx} className="py-5 first:pt-1 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-[13.5px] text-[#64748B] dark:text-[#94A3B8]">
                      {nc.originalPhrase}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" strokeWidth={1.75} />
                    <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] bg-[#EEF2FF] dark:bg-indigo-500/18 text-[14px] font-semibold text-[#4338CA] dark:text-indigo-200">
                      {nc.naturalAlternative}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSpeak(nc.naturalAlternative)}
                      title="Escuchar expresión natural"
                      aria-label={`Escuchar expresión natural: ${nc.naturalAlternative}`}
                      className="p-1 rounded-[6px] text-[#64748B] dark:text-[#94A3B8] hover:text-[#4F46E5] dark:hover:text-indigo-300 hover:bg-[#EEF2FF] dark:hover:bg-indigo-500/15 transition-colors cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" strokeWidth={1.65} />
                    </button>
                  </div>

                  <Button
                    size="sm"
                    variant={isSaved ? 'soft' : 'ghost'}
                    disabled={isSaved}
                    onClick={() => onSaveToInbox(idx)}
                    className={
                      isSaved
                        ? 'shrink-0 !bg-[#DCFCE7]/80 dark:!bg-emerald-500/15 !text-[#047857] dark:!text-emerald-300 !border-transparent'
                        : 'shrink-0'
                    }
                    iconLeft={
                      isSaved ? (
                        <Check className="w-3.5 h-3.5" strokeWidth={2.2} />
                      ) : (
                        <BookmarkPlus className="w-3.5 h-3.5" strokeWidth={1.65} />
                      )
                    }
                  >
                    {isSaved ? 'En bandeja' : 'Guardar'}
                  </Button>
                </div>

                <p className="text-[13.5px] leading-relaxed text-[#4B5563] dark:text-[#CBD5E1]">
                  {nc.meaningEs}
                </p>

                {showExample && (
                  <p className="text-[13px] italic text-[#64748B] dark:text-[#94A3B8]">
                    Ej.: &ldquo;{nc.exampleSentenceEn}&rdquo;
                  </p>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="py-6 text-[13.5px] text-[#64748B] dark:text-[#94A3B8]">
          Tu texto ya sonaba natural; no hubo sugerencias adicionales esta vez.
        </p>
      )}
    </div>
  );
}
