import { useState, type ReactNode } from 'react';
import { ChevronDown, Info, Trash2, Volume2 } from 'lucide-react';
import { MASTERY_STATUS_LABELS, type VocabWithExamples } from '@/core/types/vocab';
import { useAudio, useProfile } from '@/shared/hooks/useAppContexts';
import { Card } from '@/shared/ui/Card';

const MASTERY_STYLE: Record<
  VocabWithExamples['masteryStatus'],
  { dot: string; text: string }
> = {
  LEARNING: {
    dot: 'bg-[#D97706] dark:bg-amber-400',
    text: 'text-[#92400E] dark:text-amber-300/90',
  },
  RECEPTIVE_MASTERY: {
    dot: 'bg-[#0284C7] dark:bg-sky-400',
    text: 'text-[#075985] dark:text-sky-300/90',
  },
  PRODUCTIVE_MASTERY: {
    dot: 'bg-[#059669] dark:bg-emerald-400',
    text: 'text-[#065F46] dark:text-emerald-300/90',
  },
};

function renderHighlightedSentence(sentence: string, target: string): ReactNode {
  const cleanTarget = target.trim();
  if (!cleanTarget) return sentence;

  const escaped = cleanTarget.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`(${escaped})`, 'i').exec(sentence);
  if (!match || match.index === undefined) return sentence;

  const start = match.index;
  const end = start + match[0].length;

  return (
    <>
      {sentence.slice(0, start)}
      <mark className="bg-transparent font-semibold text-[#312E81] dark:text-[#C7D2FE] underline decoration-[#4F46E5]/35 dark:decoration-indigo-400/45 decoration-[1.5px] underline-offset-[3px]">
        {sentence.slice(start, end)}
      </mark>
      {sentence.slice(end)}
    </>
  );
}

export interface VocabItemCardProps {
  item: VocabWithExamples;
  onDelete: (id: string) => void;
}

export function VocabItemCard({ item, onDelete }: VocabItemCardProps) {
  const { speak } = useAudio();
  const { profile } = useProfile();
  const [showDetails, setShowDetails] = useState(false);

  const primaryExample = item.examples[0] ?? null;
  const extraExample = item.examples[1] ?? null;
  const highlightTarget = primaryExample?.clozeTarget?.trim() || item.word;
  const ipaToShow =
    profile?.accentPreference === 'UK' && item.ipaReceivedPronunciation
      ? item.ipaReceivedPronunciation
      : item.ipaGeneralAmerican;
  const hasNote = Boolean(item.practicalNoteEs || (item.isIrregularVerb && item.irregularForms));
  const hasDetails = Boolean(
    hasNote || item.definitionEn || item.collocations.length > 0 || extraExample || ipaToShow,
  );
  const mastery = MASTERY_STYLE[item.masteryStatus];

  return (
    <Card
      interactive
      padding="none"
      className="group overflow-hidden flex flex-col transition-[border-color,box-shadow] duration-200 hover:shadow-[0_4px_16px_rgba(15,23,42,0.06)] dark:hover:shadow-[0_6px_20px_rgba(0,0,0,0.34)]"
    >
      <div className={`px-6 pt-4 ${hasDetails ? 'pb-4' : 'pb-6'} space-y-4`}>
        {/* Quiet top rail: mastery status on left | audio + delete on right */}
        <div className="flex items-center justify-between gap-3 min-h-[28px]">
          <span
            className={`inline-flex items-center gap-1.5 text-[11.5px] font-medium tracking-[0.01em] ${mastery.text}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${mastery.dot}`} aria-hidden />
            {MASTERY_STATUS_LABELS[item.masteryStatus]}
          </span>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => void speak(item.word, 1.0)}
              title="Escuchar normal"
              aria-label={`Escuchar ${item.word}`}
              className="inline-flex items-center justify-center w-7 h-7 rounded-[7px] text-[#64748B] dark:text-[#94A3B8] hover:text-[#4F46E5] dark:hover:text-indigo-300 hover:bg-[#F3F4F8] dark:hover:bg-[#1F2737] active:scale-95 transition-all cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => void speak(item.word, 0.75)}
              title="Escuchar despacio"
              aria-label={`Escuchar ${item.word} despacio`}
              className="inline-flex items-center justify-center h-7 px-1.5 rounded-[7px] text-[11.5px] font-medium tabular-nums text-[#64748B] dark:text-[#94A3B8] hover:text-[#4F46E5] dark:hover:text-indigo-300 hover:bg-[#F3F4F8] dark:hover:bg-[#1F2737] active:scale-95 transition-all cursor-pointer"
            >
              0.75x
            </button>
            <button
              type="button"
              onClick={() => onDelete(item.id)}
              aria-label="Eliminar palabra"
              title="Eliminar"
              className="inline-flex items-center justify-center w-7 h-7 ml-1 rounded-[7px] text-[#CBD5E1] dark:text-[#475569] group-hover:text-[#94A3B8] dark:group-hover:text-[#64748B] hover:!text-[#DC2626] dark:hover:!text-rose-400 focus-visible:!text-[#DC2626] dark:focus-visible:!text-rose-400 hover:bg-[#FEE2E2]/70 dark:hover:bg-rose-500/15 active:scale-95 transition-all cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.65} />
            </button>
          </div>
        </div>

        {/* Unobstructed focal entry: editorial headword + clean Spanish meaning */}
        <div className="space-y-1">
          <h3 className="font-editorial font-semibold text-[25px] leading-[1.15] tracking-[-0.015em] text-[#111827] dark:text-[#F8FAFC] break-words">
            {item.word}
          </h3>
          <p className="text-[14px] leading-[1.45] text-[#4B5563] dark:text-[#9CA9BC]">
            {item.translationEs}
          </p>
        </div>

        {/* Soft tonal context quote with subtle inline target emphasis */}
        {primaryExample && (
          <div className="rounded-[10px] bg-[#F6F7FA] dark:bg-[#1B2230]/85 px-4 py-3 flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="font-editorial text-[15.5px] leading-[1.55] text-[#1E293B] dark:text-[#E2E8F0]">
                {renderHighlightedSentence(primaryExample.sentenceEn, highlightTarget)}
              </p>
              {primaryExample.sentenceEs && (
                <p className="text-[12.5px] leading-[1.5] text-[#64748B] dark:text-[#94A3B8]">
                  {primaryExample.sentenceEs}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void speak(primaryExample.sentenceEn, 1.0)}
              title="Escuchar oración"
              aria-label={`Escuchar oración: ${primaryExample.sentenceEn}`}
              className="inline-flex items-center justify-center w-7 h-7 -mt-0.5 -mr-1.5 rounded-[7px] text-[#94A3B8] dark:text-[#64748B] hover:text-[#4F46E5] dark:hover:text-indigo-300 hover:bg-white/90 dark:hover:bg-[#252E40] active:scale-95 transition-all cursor-pointer shrink-0"
            >
              <Volume2 className="w-3.5 h-3.5" strokeWidth={1.7} />
            </button>
          </div>
        )}
      </div>

      {/* Expandable details */}
      {hasDetails && (
        <div>
          <button
            type="button"
            onClick={() => setShowDetails((s) => !s)}
            aria-expanded={showDetails}
            className="w-full px-6 pb-3 flex items-center justify-between text-[12px] font-medium text-[#64748B] dark:text-[#8B99AE] hover:text-[#111827] dark:hover:text-[#E2E8F0] transition-colors cursor-pointer group/toggle"
          >
            <span className="w-full flex items-center justify-between pt-3 border-t border-[#EFF1F5] dark:border-[#202736]">
              <span className="inline-flex items-center gap-1.5">
                <span className="group-hover/toggle:text-[#4F46E5] dark:group-hover/toggle:text-indigo-300 transition-colors">
                  {showDetails ? 'Ocultar detalles' : 'Ver detalles'}
                </span>
                {!showDetails && hasNote && (
                  <span className="text-[11.5px] font-normal text-[#94A3B8] dark:text-[#64748B]">
                    · incluye nota de uso
                  </span>
                )}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#94A3B8] dark:text-[#64748B] group-hover/toggle:text-[#4F46E5] dark:group-hover/toggle:text-indigo-300 transition-transform duration-200 ${
                  showDetails ? 'rotate-180' : ''
                }`}
                strokeWidth={1.85}
              />
            </span>
          </button>

          {showDetails && (
            <div className="px-6 py-4 bg-[#F7F8FB] dark:bg-[#101520] border-t border-[#E8ECF3] dark:border-[#1E2636] space-y-3.5 text-[12.5px]">
              {hasNote && (
                <div className="flex items-start gap-2.5 text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                  <Info
                    className="w-3.5 h-3.5 text-[#4F46E5]/85 dark:text-indigo-300 shrink-0 mt-[3px]"
                    strokeWidth={1.8}
                  />
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {item.isIrregularVerb && item.irregularForms && (
                      <span className="px-2 py-0.5 rounded-[6px] bg-white dark:bg-[#1A2130] border border-[#E5E8EF] dark:border-[#263044] text-[#111827] dark:text-[#F1F5F9] font-medium tabular-nums">
                        {item.irregularForms.base} · {item.irregularForms.past} ·{' '}
                        {item.irregularForms.participle}
                      </span>
                    )}
                    {item.practicalNoteEs && <span>{item.practicalNoteEs}</span>}
                  </div>
                </div>
              )}

              {item.definitionEn && (
                <div className="space-y-1">
                  <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B] dark:text-[#7C8BA1]">
                    En inglés
                  </div>
                  <p className="text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                    {item.definitionEn}
                  </p>
                </div>
              )}

              {item.collocations.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B] dark:text-[#7C8BA1]">
                    Combinaciones
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {item.collocations.map((col, idx) => (
                      <span
                        key={`${col}_${idx}`}
                        className="px-2.5 py-0.5 rounded-[6px] bg-white dark:bg-[#1A2130] border border-[#E5E8EF] dark:border-[#263044] text-[12px] text-[#374151] dark:text-[#E2E8F0]"
                      >
                        {col}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {extraExample && (
                <div className="space-y-1">
                  <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B] dark:text-[#7C8BA1]">
                    Otro ejemplo
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-editorial text-[14.5px] leading-[1.5] text-[#334155] dark:text-[#CBD5E1]">
                      {extraExample.sentenceEn}
                    </p>
                    <button
                      type="button"
                      onClick={() => void speak(extraExample.sentenceEn, 1.0)}
                      title="Escuchar otro ejemplo"
                      aria-label={`Escuchar otro ejemplo: ${extraExample.sentenceEn}`}
                      className="inline-flex items-center justify-center w-6 h-6 rounded-[6px] text-[#94A3B8] dark:text-[#64748B] hover:text-[#4F46E5] dark:hover:text-indigo-300 hover:bg-white dark:hover:bg-[#1F2737] transition-colors cursor-pointer shrink-0"
                    >
                      <Volume2 className="w-3.5 h-3.5" strokeWidth={1.7} />
                    </button>
                  </div>
                </div>
              )}

              {ipaToShow && (
                <div className="flex items-baseline justify-between gap-3 pt-2.5 border-t border-[#E8ECF3] dark:border-[#1E2636]">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B] dark:text-[#7C8BA1]">
                    Pronunciación
                  </span>
                  <span className="font-phonetic text-[14px] text-[#1E293B] dark:text-[#E2E8F0]">
                    {ipaToShow}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
