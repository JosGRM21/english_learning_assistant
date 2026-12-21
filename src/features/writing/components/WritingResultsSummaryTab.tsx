import { Check } from 'lucide-react';
import type { WritingQualitativeNotes } from '@/core/types/writing';

export interface WritingResultsSummaryTabProps {
  overallFeedbackEs: string;
  achievementsEs: string[];
  qualitativeNotes: WritingQualitativeNotes;
}

export function WritingResultsSummaryTab({
  overallFeedbackEs,
  achievementsEs,
  qualitativeNotes,
}: WritingResultsSummaryTabProps) {
  const notes = [
    { label: 'Claridad', text: qualitativeNotes.clarityEs },
    { label: 'Variedad', text: qualitativeNotes.varietyEs },
    { label: 'Fluidez del texto', text: qualitativeNotes.flowEs },
    { label: 'Naturalidad', text: qualitativeNotes.naturalnessEs },
  ];

  return (
    <div className="space-y-6 pt-1">
      <p className="text-[14.5px] leading-[1.7] text-[#374151] dark:text-[#CBD5E1]">
        {overallFeedbackEs}
      </p>

      {achievementsEs.length > 0 && (
        <div className="space-y-2.5">
          <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
            Lo que hiciste bien
          </div>
          <ul className="space-y-2 text-[13.5px] text-[#374151] dark:text-[#CBD5E1]">
            {achievementsEs.map((ach, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <Check
                  className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0 mt-0.5"
                  strokeWidth={2.25}
                />
                <span>{ach}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="pt-5 border-t border-[#E5E8EF] dark:border-[#222A3A] grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5">
        {notes.map((note) => (
          <div key={note.label} className="space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              {note.label}
            </div>
            <p className="text-[13.5px] leading-relaxed text-[#111827] dark:text-[#F1F5F9]">
              {note.text}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
