import { useLayoutEffect, useRef } from 'react';
import { ChevronDown, Lightbulb, Pencil, RefreshCw, Sparkles } from 'lucide-react';
import type { WritingContextPayload } from '@/core/types/coordinator';
import type { WritingStyleMode, WritingTopicFormat } from '@/core/types/writing';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { Badge } from '@/shared/ui/Badge';
import { WRITING_FORMATS, WRITING_FORMAT_MAP } from '../constants/writingPrompts';
import { countWords } from '../hooks/useWritingSession';

export interface WritingComposerStepProps {
  mode: 'quick' | 'guided';
  styleMode: WritingStyleMode;
  onStyleModeChange: (val: WritingStyleMode) => void;
  topicFormat: WritingTopicFormat;
  onTopicFormatChange: (val: WritingTopicFormat) => void;
  onCyclePrompt: () => void;
  promptGuide: string;
  contextNote: string;
  onContextNoteChange: (val: string) => void;
  minWords: number;
  draft1: string;
  onDraft1Change: (val: string) => void;
  writingContext: WritingContextPayload | null;
  loadingAi: boolean;
  onSubmit: () => void;
}

const STYLE_TABS: Array<{ id: WritingStyleMode; label: string }> = [
  { id: 'NATURAL', label: 'Natural' },
  { id: 'FORMAL', label: 'Formal' },
];

export function WritingComposerStep({
  mode,
  styleMode,
  onStyleModeChange,
  topicFormat,
  onTopicFormatChange,
  onCyclePrompt,
  promptGuide,
  contextNote,
  onContextNoteChange,
  minWords,
  draft1,
  onDraft1Change,
  writingContext,
  loadingAi,
  onSubmit,
}: WritingComposerStepProps) {
  const wordCount = countWords(draft1);
  const ready = wordCount >= minWords;
  const activeFormat = WRITING_FORMAT_MAP[topicFormat];
  const isFree = topicFormat === 'FREE';
  const editablePromptValue = contextNote !== '' ? contextNote : promptGuide;
  const promptRef = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    const el = promptRef.current;
    if (!el || isFree) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [editablePromptValue, isFree]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <Card padding="lg" className="lg:col-span-2 space-y-5">
        {/* Single-row top toolbar: Style underline tabs (binary) + Format select (4 options) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E8EF] dark:border-[#222A3A]">
          <div
            role="tablist"
            aria-label="Estilo de evaluación"
            className="flex items-center gap-5"
          >
            {STYLE_TABS.map((tab) => {
              const active = styleMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onStyleModeChange(tab.id)}
                  className={`relative pb-2.5 text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'text-[#111827] dark:text-[#F1F5F9]'
                      : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-[-1px] h-[2px] rounded-full bg-[#4F46E5] dark:bg-indigo-400" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative pb-2 flex items-center gap-2">
            <label
              htmlFor="writing-topic-format"
              className="text-[12px] text-[#64748B] dark:text-[#94A3B8] hidden sm:inline"
            >
              Formato
            </label>
            <div className="relative">
              <select
                id="writing-topic-format"
                aria-label="Formato del tema"
                value={topicFormat}
                onChange={(e) => onTopicFormatChange(e.target.value as WritingTopicFormat)}
                className="appearance-none h-8 pl-3 pr-8 rounded-[8px] border border-[#E5E8EF] dark:border-[#2A3347] bg-[#F8F9FB] dark:bg-[#1B2232] text-[12.5px] font-medium text-[#111827] dark:text-[#F1F5F9] hover:border-[#CBD5E1] dark:hover:border-[#3A455C] transition-colors cursor-pointer"
              >
                {WRITING_FORMATS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                strokeWidth={1.75}
              />
            </div>
          </div>
        </div>

        {/* Single unified editable topic area */}
        {isFree ? (
          <input
            type="text"
            aria-label="Título opcional"
            value={contextNote}
            onChange={(e) => onContextNoteChange(e.target.value)}
            placeholder="Título o contexto breve (opcional)..."
            className="w-full h-10 px-3.5 rounded-[8px] bg-[#F8F9FB] dark:bg-[#101520] border border-transparent hover:border-[#E5E8EF] dark:hover:border-[#242C3D] focus:border-[#4F46E5]/60 dark:focus:border-indigo-400/60 text-[13.5px] font-medium text-[#111827] dark:text-[#F1F5F9] placeholder-[#94A3B8] transition-colors"
          />
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] uppercase tracking-wider">
                Idea para hoy
                <Pencil className="w-3 h-3 opacity-60" strokeWidth={1.75} />
              </span>
              <button
                type="button"
                onClick={onCyclePrompt}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-[#4F46E5] dark:text-indigo-300 hover:underline cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" strokeWidth={1.75} />
                <span>Otro tema</span>
              </button>
            </div>

            <textarea
              ref={promptRef}
              rows={1}
              aria-label="Tema editable"
              value={editablePromptValue}
              onChange={(e) => onContextNoteChange(e.target.value)}
              placeholder={activeFormat.placeholder}
              className="block w-full px-3.5 py-2.5 rounded-r-[8px] rounded-l-none bg-[#F8F9FB] dark:bg-[#101520] border-l-[3px] border-l-[#4F46E5]/70 dark:border-l-indigo-400/70 border-y border-r border-y-transparent border-r-transparent hover:bg-[#F3F5F9] dark:hover:bg-[#131926] focus:border-y-[#E5E8EF] dark:focus:border-y-[#2A3347] focus:border-r-[#E5E8EF] dark:focus:border-r-[#2A3347] text-[13.5px] leading-[1.55] text-[#111827] dark:text-[#F1F5F9] placeholder-[#94A3B8] resize-none overflow-hidden transition-colors"
            />
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-[13px] font-medium">
              {mode === 'quick'
                ? 'Escribe un párrafo breve (40–80 palabras)'
                : 'Paso 1 · Escribe tu primer borrador (100–200 palabras)'}
            </label>
            <span
              className={`text-[12px] tabular-nums ${
                ready ? 'text-[#047857] dark:text-emerald-300' : 'text-[#94A3B8]'
              }`}
            >
              {wordCount} / mín. {minWords} palabras
            </span>
          </div>
          <textarea
            rows={8}
            value={draft1}
            onChange={(e) => onDraft1Change(e.target.value)}
            placeholder="Escribe aquí en inglés con tus propias palabras, sin preocuparte por los errores..."
            className="w-full p-3.5 rounded-[8px] border border-[#E5E8EF] dark:border-[#242C3D] bg-[#F8F9FB] dark:bg-[#1C2230] text-[14px] text-[#111827] dark:text-[#F1F5F9] placeholder-[#94A3B8] leading-relaxed resize-y"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12px] text-[#94A3B8]">
            {styleMode === 'NATURAL'
              ? 'Priorizamos inglés vivo y hablado, no reglas de coma ni estilo formal.'
              : 'Revisaremos también cohesión, puntuación y registro profesional.'}
          </span>
          <Button
            loading={loadingAi}
            disabled={!ready}
            onClick={onSubmit}
            iconLeft={<Sparkles className="w-4 h-4" strokeWidth={1.5} />}
          >
            {mode === 'quick' ? 'Ver resultados' : 'Recibir pistas de mejora'}
          </Button>
        </div>
      </Card>

      <div className="space-y-4">
        <Card className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold">
            <Lightbulb className="w-4 h-4 text-[#F59E0B]" strokeWidth={1.5} />
            <span>Recuerda vigilar hoy</span>
          </div>
          {writingContext && writingContext.topErrorReminders.length > 0 ? (
            <ul className="space-y-2 text-[12.5px] text-[#4B5563] dark:text-[#CBD5E1]">
              {writingContext.topErrorReminders.map((rem) => (
                <li
                  key={rem.patternKey}
                  className="p-2.5 rounded-[8px] bg-[#F8F9FB] dark:bg-[#1C2230]"
                >
                  <div className="font-medium text-[#111827] dark:text-[#F1F5F9]">
                    {rem.titleEs}
                  </div>
                  <div>{rem.tipEs}</div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[12.5px] text-[#94A3B8]">
              A medida que corrijas errores, aquí verás tus 2 recordatorios clave antes de escribir.
            </p>
          )}
        </Card>

        <Card className="space-y-2">
          <h4 className="text-[13px] font-semibold">Expresiones para activar</h4>
          {writingContext && writingContext.targetWords.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {writingContext.targetWords.map((w) => (
                <Badge key={w.word} tone="indigo">
                  {w.word}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-[12.5px] text-[#94A3B8]">
              Tus palabras recientes en repaso aparecerán aquí para usarlas de forma natural.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
