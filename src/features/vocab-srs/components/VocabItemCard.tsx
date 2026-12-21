import { useState } from 'react';
import { ChevronDown, ChevronUp, Info, Trash2, Volume2 } from 'lucide-react';
import { MASTERY_STATUS_LABELS, type VocabWithExamples } from '@/core/types/vocab';
import { useAudio, useProfile } from '@/shared/hooks/useAppContexts';
import { Card } from '@/shared/ui/Card';
import { Badge, type BadgeTone } from '@/shared/ui/Badge';

const MASTERY_TONE: Record<VocabWithExamples['masteryStatus'], BadgeTone> = {
  LEARNING: 'warning',
  RECEPTIVE_MASTERY: 'info',
  PRODUCTIVE_MASTERY: 'success',
};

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
  const ipaToShow =
    profile?.accentPreference === 'UK' && item.ipaReceivedPronunciation
      ? item.ipaReceivedPronunciation
      : item.ipaGeneralAmerican;
  const hasNote = Boolean(item.practicalNoteEs || (item.isIrregularVerb && item.irregularForms));
  const hasDetails = Boolean(
    hasNote || item.definitionEn || item.collocations.length > 0 || extraExample || ipaToShow,
  );

  return (
    <Card
      interactive
      padding="none"
      className="group overflow-hidden flex flex-col justify-between"
    >
      <div className="p-5 space-y-4">
        {/* Header: Headword + unified audio control on left | Mastery badge + quiet delete on right */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-[20px] font-semibold tracking-[-0.02em] leading-tight text-[#111827] dark:text-[#F1F5F9]">
                {item.word}
              </h3>

              {/* Unified compact audio control */}
              <div className="inline-flex items-center rounded-full bg-[#F3F5F9] dark:bg-[#1C2230] p-0.5">
                <button
                  type="button"
                  onClick={() => void speak(item.word, 1.0)}
                  title="Escuchar normal"
                  aria-label={`Escuchar ${item.word}`}
                  className="inline-flex items-center justify-center w-6 h-6 rounded-full text-[#4F46E5] dark:text-indigo-300 hover:bg-white dark:hover:bg-[#273044] transition-colors cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" strokeWidth={1.85} />
                </button>
                <button
                  type="button"
                  onClick={() => void speak(item.word, 0.75)}
                  title="Escuchar despacio"
                  aria-label={`Escuchar ${item.word} despacio`}
                  className="px-2 h-6 rounded-full text-[11px] font-medium text-[#4B5563] dark:text-[#CBD5E1] hover:bg-white dark:hover:bg-[#273044] transition-colors cursor-pointer tabular-nums"
                >
                  0.75x
                </button>
              </div>
            </div>

            <p className="text-[14px] text-[#4B5563] dark:text-[#94A3B8] leading-snug">
              {item.translationEs}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
            <Badge tone={MASTERY_TONE[item.masteryStatus]}>
              {MASTERY_STATUS_LABELS[item.masteryStatus]}
            </Badge>
            <button
              type="button"
              onClick={() => onDelete(item.id)}
              aria-label="Eliminar palabra"
              title="Eliminar"
              className="p-1.5 rounded-[8px] text-[#94A3B8]/60 group-hover:text-[#94A3B8] hover:!text-[#B91C1C] dark:hover:!text-rose-300 hover:bg-[#FEE2E2]/60 dark:hover:bg-rose-500/15 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
            </button>
          </div>
        </div>

        {/* Borderless editorial example quote with subtle left accent */}
        {primaryExample && (
          <div className="pl-3.5 border-l-[2px] border-[#4F46E5]/40 dark:border-indigo-400/40 flex items-start justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="font-editorial text-[16px] leading-[1.55] text-[#111827] dark:text-[#F1F5F9]">
                {primaryExample.sentenceEn}
              </p>
              {primaryExample.sentenceEs && (
                <p className="text-[12.5px] leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                  {primaryExample.sentenceEs}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void speak(primaryExample.sentenceEn, 1.0)}
              title="Escuchar oración"
              aria-label={`Escuchar oración: ${primaryExample.sentenceEn}`}
              className="p-1.5 rounded-full text-[#64748B] dark:text-[#94A3B8] hover:text-[#4F46E5] dark:hover:text-indigo-300 hover:bg-[#EEF2FF] dark:hover:bg-indigo-500/15 transition-colors cursor-pointer shrink-0"
            >
              <Volume2 className="w-3.5 h-3.5" strokeWidth={1.65} />
            </button>
          </div>
        )}
      </div>

      {/* Expandable details panel anchored cleanly to the card bottom */}
      {hasDetails && (
        <div className="border-t border-[#E5E8EF]/80 dark:border-[#222A3A]">
          <button
            type="button"
            onClick={() => setShowDetails((s) => !s)}
            aria-expanded={showDetails}
            className="w-full px-5 py-2.5 flex items-center justify-between text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#4F46E5] dark:hover:text-indigo-300 hover:bg-[#F8F9FB]/70 dark:hover:bg-white/[0.02] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <span>{showDetails ? 'Ocultar detalles' : 'Ver detalles'}</span>
              {!showDetails && hasNote && (
                <span className="text-[11px] font-normal text-[#94A3B8] dark:text-[#64748B]">
                  · incluye nota de uso
                </span>
              )}
            </span>
            {showDetails ? (
              <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.85} />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.85} />
            )}
          </button>

          {showDetails && (
            <div className="px-5 pb-4 pt-3 bg-[#F8F9FB]/75 dark:bg-[#101520]/80 border-t border-[#E5E8EF]/70 dark:border-[#1E2636] space-y-3 text-[12.5px]">
              {hasNote && (
                <div className="flex items-start gap-2 text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                  <Info
                    className="w-3.5 h-3.5 text-[#4F46E5]/80 dark:text-indigo-300 shrink-0 mt-0.5"
                    strokeWidth={1.75}
                  />
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {item.isIrregularVerb && item.irregularForms && (
                      <span className="px-2 py-0.5 rounded-[6px] bg-white dark:bg-[#1A2130] border border-[#E5E8EF]/80 dark:border-[#252E40] text-[#111827] dark:text-[#F1F5F9] font-medium tabular-nums">
                        {item.irregularForms.base} · {item.irregularForms.past} ·{' '}
                        {item.irregularForms.participle}
                      </span>
                    )}
                    {item.practicalNoteEs && <span>{item.practicalNoteEs}</span>}
                  </div>
                </div>
              )}
              {item.definitionEn && (
                <div className="space-y-0.5">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                    En inglés
                  </div>
                  <p className="text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                    {item.definitionEn}
                  </p>
                </div>
              )}

              {item.collocations.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                    Combinaciones
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {item.collocations.map((col, idx) => (
                      <span
                        key={`${col}_${idx}`}
                        className="px-2 py-0.5 rounded-[6px] bg-white dark:bg-[#1A2130] border border-[#E5E8EF]/80 dark:border-[#252E40] text-[12px] text-[#374151] dark:text-[#E2E8F0]"
                      >
                        {col}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {extraExample && (
                <div className="space-y-0.5">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                    Otro ejemplo
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                      {extraExample.sentenceEn}
                    </p>
                    <button
                      type="button"
                      onClick={() => void speak(extraExample.sentenceEn, 1.0)}
                      title="Escuchar otro ejemplo"
                      aria-label={`Escuchar otro ejemplo: ${extraExample.sentenceEn}`}
                      className="p-1 rounded-full text-[#64748B] dark:text-[#94A3B8] hover:text-[#4F46E5] dark:hover:text-indigo-300 hover:bg-[#EEF2FF] dark:hover:bg-indigo-500/15 transition-colors cursor-pointer shrink-0"
                    >
                      <Volume2 className="w-3.5 h-3.5" strokeWidth={1.65} />
                    </button>
                  </div>
                </div>
              )}

              {ipaToShow && (
                <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-[#E5E8EF]/65 dark:border-[#1E2636]">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                    Pronunciación
                  </span>
                  <span className="font-phonetic text-[14px] text-[#111827] dark:text-[#E2E8F0]">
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
