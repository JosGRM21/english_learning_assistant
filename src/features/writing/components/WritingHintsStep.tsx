import React, { useMemo } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { WritingHintItem } from '@/core/types/writing';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { countWords } from '../hooks/useWritingSession';

export interface WritingHintsStepProps {
  draft1: string;
  encouragementEs: string;
  hints: WritingHintItem[];
  draft2: string;
  onDraft2Change: (val: string) => void;
  minWords: number;
  loadingAi: boolean;
  onBack: () => void;
  onSubmit: () => void;
}

function renderHighlightedDraft(draft1: string, hints: WritingHintItem[]): React.ReactNode {
  const ranges: Array<{ start: number; end: number; number: number }> = [];
  const lower = draft1.toLowerCase();

  hints.forEach((h, hintIdx) => {
    const frag = h.highlightedFragment.trim();
    if (!frag) return;
    const idx = lower.indexOf(frag.toLowerCase());
    if (idx < 0) return;
    const end = idx + frag.length;
    const overlaps = ranges.some((r) => idx < r.end && end > r.start);
    if (!overlaps) ranges.push({ start: idx, end, number: hintIdx + 1 });
  });

  if (ranges.length === 0) return draft1;
  ranges.sort((a, b) => a.start - b.start);

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  ranges.forEach((r, i) => {
    if (r.start > cursor) {
      parts.push(<React.Fragment key={`t_${i}`}>{draft1.slice(cursor, r.start)}</React.Fragment>);
    }
    parts.push(
      <mark
        key={`m_${i}`}
        className="inline px-1 py-0.5 rounded-[5px] bg-[#FEF3C7]/90 dark:bg-amber-500/20 text-[#92400E] dark:text-amber-200 font-medium"
      >
        <sup className="mr-0.5 text-[10px] font-bold text-[#B45309] dark:text-amber-300">
          {r.number}
        </sup>
        {draft1.slice(r.start, r.end)}
      </mark>,
    );
    cursor = r.end;
  });
  if (cursor < draft1.length) {
    parts.push(<React.Fragment key="t_end">{draft1.slice(cursor)}</React.Fragment>);
  }
  return parts;
}

export function WritingHintsStep({
  draft1,
  encouragementEs,
  hints,
  draft2,
  onDraft2Change,
  minWords,
  loadingAi,
  onBack,
  onSubmit,
}: WritingHintsStepProps) {
  const highlighted = useMemo(() => renderHighlightedDraft(draft1, hints), [draft1, hints]);
  const wordCount = countWords(draft2);
  const ready = wordCount >= minWords;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Card padding="lg" className="space-y-4">
        <div className="space-y-1">
          <h3 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#111827] dark:text-[#F1F5F9]">
            Paso 2 · Pistas para pulir tu borrador
          </h3>
          <p className="text-[13px] leading-relaxed text-[#4B5563] dark:text-[#94A3B8]">
            {encouragementEs}
          </p>
        </div>

        <div className="p-4 rounded-[10px] bg-[#F8F9FB] dark:bg-[#101520] border border-[#E5E8EF]/85 dark:border-[#222A3A] space-y-2">
          <div className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] uppercase tracking-wider">
            Tu Borrador 1{hints.length > 0 ? ' con partes marcadas' : ''}
          </div>
          <p className="text-[14.5px] leading-[1.75] text-[#111827] dark:text-[#F1F5F9] whitespace-pre-wrap">
            {highlighted}
          </p>
        </div>

        {hints.length > 0 ? (
          <div className="space-y-2.5">
            {hints.map((h, idx) => (
              <div
                key={h.id}
                className="p-3.5 rounded-[10px] bg-[#F8F9FB] dark:bg-[#101520] border border-[#E5E8EF]/85 dark:border-[#222A3A] border-l-[3px] border-l-[#D97706] dark:border-l-amber-400/80 flex items-start gap-3 text-[13px]"
              >
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#FEF3C7] dark:bg-amber-500/20 text-[#92400E] dark:text-amber-300 text-[11px] font-bold shrink-0 mt-0.5 tabular-nums">
                  {idx + 1}
                </span>
                <div className="space-y-1 min-w-0">
                  <div className="font-medium text-[#111827] dark:text-[#F1F5F9]">
                    Revisa:{' '}
                    <span className="text-[#B45309] dark:text-amber-300">
                      &ldquo;{h.highlightedFragment}&rdquo;
                    </span>
                  </div>
                  <p className="text-[#4B5563] dark:text-[#CBD5E1] leading-relaxed">{h.hintEs}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-3.5 rounded-[10px] bg-[#DCFCE7]/50 dark:bg-emerald-500/10 border border-[#10B981]/25 dark:border-emerald-400/25 text-[13px] text-[#047857] dark:text-emerald-300 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} />
            <span>
              No detectamos errores clave en este borrador. Puedes pulir alguna idea si quieres o
              pasar directo a la evaluación final.
            </span>
          </div>
        )}
      </Card>

      <Card padding="lg" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#111827] dark:text-[#F1F5F9]">
            Mejora tu texto (Borrador 2)
          </h3>
          <span
            className={`text-[12px] tabular-nums ${
              ready ? 'text-[#047857] dark:text-emerald-300' : 'text-[#94A3B8]'
            }`}
          >
            {wordCount} / mín. {minWords} palabras
          </span>
        </div>
        <textarea
          rows={11}
          value={draft2}
          onChange={(e) => onDraft2Change(e.target.value)}
          className="w-full p-4 rounded-[10px] border border-[#E5E8EF] dark:border-[#242C3D] bg-[#F8F9FB] dark:bg-[#101520] text-[14.5px] text-[#111827] dark:text-[#F1F5F9] leading-[1.7] resize-y"
        />
        <div className="flex justify-between items-center gap-2">
          <Button variant="ghost" onClick={onBack}>
            Volver al paso 1
          </Button>
          <Button loading={loadingAi} disabled={!ready} onClick={onSubmit}>
            Evaluar versión final
          </Button>
        </div>
      </Card>
    </div>
  );
}
