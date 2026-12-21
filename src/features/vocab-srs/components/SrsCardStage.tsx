import { useEffect, useMemo, useState } from 'react';
import { Eye, Volume2 } from 'lucide-react';
import type { SessionCardEntry } from '@/core/srs/SrsSessionEngine';
import type { FsrsGrade } from '@/core/types/srs';
import { useAudio, useProfile } from '@/shared/hooks/useAppContexts';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';

export interface SrsCardStageProps {
  entry: SessionCardEntry;
  previewDays: Record<FsrsGrade, number>;
  onCheckCloze: (typed: string, expected: string) => boolean;
  onSubmitGrade: (grade: FsrsGrade) => void;
}

export function SrsCardStage({
  entry,
  previewDays,
  onCheckCloze,
  onSubmitGrade,
}: SrsCardStageProps) {
  const { speak } = useAudio();
  const { profile } = useProfile();

  const [revealed, setRevealed] = useState(false);
  const [clozeInput, setClozeInput] = useState('');
  const [clozeChecked, setClozeChecked] = useState<boolean | null>(null);
  const [showExtraDetails, setShowExtraDetails] = useState(false);

  const sentence = entry.contextExample?.sentenceEn ?? entry.vocab.word;
  const clozeTarget = entry.contextExample?.clozeTarget ?? entry.vocab.word;
  const immersionMode = Boolean(
    profile?.immersionDefinitionsEnabled &&
      ['B2', 'C1', 'C2'].includes(profile?.currentCefr ?? 'B1'),
  );

  useEffect(() => {
    setRevealed(false);
    setClozeInput('');
    setClozeChecked(null);
    setShowExtraDetails(false);

    if (entry.modality === 'AUDIO_FIRST') {
      void speak(sentence, 1.0);
    }
  }, [entry.card.id, entry.modality, sentence, speak]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') {
        if (e.key === 'Enter' && entry.modality === 'CLOZE' && !revealed) {
          e.preventDefault();
          const ok = onCheckCloze(clozeInput, clozeTarget);
          setClozeChecked(ok);
          setRevealed(true);
        }
        return;
      }

      if (e.key === ' ' && !revealed) {
        e.preventDefault();
        setRevealed(true);
        return;
      }
      if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        void speak(sentence, 1.0);
        return;
      }
      if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        void speak(sentence, 0.75);
        return;
      }
      if (revealed) {
        if (e.key === '1') onSubmitGrade(1);
        else if (e.key === '2') onSubmitGrade(2);
        else if (e.key === '3') onSubmitGrade(3);
        else if (e.key === '4') onSubmitGrade(4);
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    revealed,
    clozeInput,
    clozeTarget,
    entry.modality,
    sentence,
    speak,
    onCheckCloze,
    onSubmitGrade,
  ]);

  const maskedSentence = useMemo(() => {
    if (!entry.contextExample) return '[ ____ ]';
    const escaped = clozeTarget.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return entry.contextExample.sentenceEn.replace(new RegExp(escaped, 'i'), '[ ____ ]');
  }, [entry.contextExample, clozeTarget]);

  const ipaToShow =
    profile?.accentPreference === 'UK' && entry.vocab.ipaReceivedPronunciation
      ? entry.vocab.ipaReceivedPronunciation
      : entry.vocab.ipaGeneralAmerican;

  return (
    <Card padding="lg" className="max-w-2xl mx-auto space-y-5">
      {/* Clean Stimulus Front (no timer, no US/UK toggle, no front IPA) */}
      <div className="space-y-3 text-center py-4">
        {entry.modality === 'AUDIO_FIRST' && !revealed ? (
          <div className="space-y-3">
            <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8]">
              Escucha primero e intenta comprender la frase sin leerla
            </p>
            <div className="flex items-center justify-center gap-2">
              <Button
                variant="soft"
                onClick={() => void speak(sentence, 1.0)}
                iconLeft={<Volume2 className="w-4 h-4" strokeWidth={1.75} />}
              >
                Escuchar (R)
              </Button>
              <Button variant="secondary" onClick={() => void speak(sentence, 0.75)}>
                Despacio 0.75x (S)
              </Button>
            </div>
          </div>
        ) : entry.modality === 'CLOZE' && !revealed ? (
          <div className="space-y-3">
            <p className="text-[18px] font-medium text-[#111827] dark:text-[#F1F5F9]">
              {maskedSentence}
            </p>
            <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8]">
              Significado: {entry.vocab.translationEs}
            </p>
            <div className="max-w-sm mx-auto flex gap-2 pt-1">
              <input
                autoFocus
                type="text"
                value={clozeInput}
                onChange={(e) => setClozeInput(e.target.value)}
                placeholder="Escribe la expresión..."
                className="flex-1 h-9.5 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#242C3D] bg-[#F8F9FB] dark:bg-[#1C2230] text-[13.5px] text-[#111827] dark:text-[#F1F5F9]"
              />
              <Button
                onClick={() => {
                  const ok = onCheckCloze(clozeInput, clozeTarget);
                  setClozeChecked(ok);
                  setRevealed(true);
                }}
              >
                Comprobar
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-[20px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
              {entry.vocab.word}
            </p>
            {entry.contextExample && (
              <p className="text-[15px] text-[#4B5563] dark:text-[#CBD5E1]">
                {entry.contextExample.sentenceEn}
              </p>
            )}
            <div className="flex items-center justify-center gap-2 pt-1">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void speak(sentence, 1.0)}
                iconLeft={<Volume2 className="w-3.5 h-3.5" strokeWidth={1.75} />}
              >
                Escuchar (R)
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void speak(sentence, 0.75)}>
                0.75x (S)
              </Button>
            </div>
          </div>
        )}
      </div>

      {!revealed ? (
        <div className="flex justify-center pt-2">
          <Button
            size="lg"
            onClick={() => setRevealed(true)}
            iconLeft={<Eye className="w-4 h-4" strokeWidth={1.5} />}
          >
            Mostrar respuesta (Espacio)
          </Button>
        </div>
      ) : (
        <div className="space-y-4 pt-4 border-t border-[#E5E8EF] dark:border-[#242C3D]">
          {clozeChecked !== null && (
            <div
              className={`px-3 py-2 rounded-[8px] text-[13px] font-medium border ${
                clozeChecked
                  ? 'bg-[#DCFCE7] dark:bg-emerald-500/15 border-transparent dark:border-emerald-400/25 text-[#047857] dark:text-emerald-300'
                  : 'bg-[#FEF3C7] dark:bg-amber-500/15 border-transparent dark:border-amber-400/25 text-[#B45309] dark:text-amber-300'
              }`}
            >
              {clozeChecked
                ? '¡Bien escrito!'
                : `Esperado: "${clozeTarget}"`}
            </div>
          )}

          <div className="space-y-1.5">
            {immersionMode && entry.vocab.definitionEn && (
              <p className="text-[15px] font-medium text-[#111827] dark:text-[#F1F5F9]">
                {entry.vocab.definitionEn}
              </p>
            )}
            <p className="text-[16px] font-semibold text-[#4F46E5] dark:text-indigo-300">
              {entry.vocab.translationEs}
            </p>
            {entry.contextExample?.sentenceEs && (
              <p className="text-[13px] text-[#4B5563] dark:text-[#CBD5E1]">
                {entry.contextExample.sentenceEs}
              </p>
            )}
          </div>

          {(entry.vocab.practicalNoteEs ||
            (entry.vocab.isIrregularVerb && entry.vocab.irregularForms)) && (
            <div className="p-3 rounded-[8px] bg-[#F8F9FB] dark:bg-[#1C2230] text-[12.5px] text-[#4B5563] dark:text-[#CBD5E1] space-y-1">
              {entry.vocab.isIrregularVerb && entry.vocab.irregularForms && (
                <p className="font-medium text-[#111827] dark:text-[#F1F5F9]">
                  Formas irregulares: {entry.vocab.irregularForms.base} ·{' '}
                  {entry.vocab.irregularForms.past} · {entry.vocab.irregularForms.participle}
                </p>
              )}
              {entry.vocab.practicalNoteEs && <p>{entry.vocab.practicalNoteEs}</p>}
            </div>
          )}

          <div>
            <button
              type="button"
              onClick={() => setShowExtraDetails((s) => !s)}
              className="text-[12px] font-medium text-[#4F46E5] dark:text-indigo-300 hover:underline cursor-pointer"
            >
              {showExtraDetails ? 'Ocultar detalles' : 'Ver detalles'}
            </button>
            {showExtraDetails && (
              <div className="mt-2 text-[12.5px] text-[#4B5563] dark:text-[#CBD5E1] space-y-1">
                {!immersionMode && entry.vocab.definitionEn && (
                  <p>Definición en inglés: {entry.vocab.definitionEn}</p>
                )}
                {entry.vocab.collocations.length > 0 && (
                  <p>Combinaciones: {entry.vocab.collocations.join(' · ')}</p>
                )}
                {ipaToShow && (
                  <p>
                    Pronunciación: <span className="font-phonetic">{ipaToShow}</span>
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 4 Classic Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
            {(
              [
                {
                  grade: 1 as FsrsGrade,
                  label: 'Repetir',
                  shortcut: '1',
                  cls: 'bg-[#FEE2E2] dark:bg-rose-500/18 text-[#B91C1C] dark:text-rose-200 hover:bg-[#FECACA] dark:hover:bg-rose-500/28 border border-transparent dark:border-rose-400/25',
                },
                {
                  grade: 2 as FsrsGrade,
                  label: 'Difícil',
                  shortcut: '2',
                  cls: 'bg-[#FEF3C7] dark:bg-amber-500/18 text-[#B45309] dark:text-amber-200 hover:bg-[#FDE68A] dark:hover:bg-amber-500/28 border border-transparent dark:border-amber-400/25',
                },
                {
                  grade: 3 as FsrsGrade,
                  label: 'Bueno',
                  shortcut: '3',
                  cls: 'bg-[#DCFCE7] dark:bg-emerald-500/18 text-[#047857] dark:text-emerald-200 hover:bg-[#BBF7D0] dark:hover:bg-emerald-500/28 border border-transparent dark:border-emerald-400/25',
                },
                {
                  grade: 4 as FsrsGrade,
                  label: 'Fácil',
                  shortcut: '4',
                  cls: 'bg-[#DBEAFE] dark:bg-sky-500/18 text-[#1D4ED8] dark:text-sky-200 hover:bg-[#BFDBFE] dark:hover:bg-sky-500/28 border border-transparent dark:border-sky-400/25',
                },
              ]
            ).map((btn) => (
              <button
                key={btn.grade}
                type="button"
                onClick={() => onSubmitGrade(btn.grade)}
                className={`py-2.5 px-3 rounded-[8px] font-medium text-[13px] transition-colors cursor-pointer flex flex-col items-center ${btn.cls}`}
              >
                <span>
                  {btn.label} ({btn.shortcut})
                </span>
                <span className="text-[11px] opacity-80 tabular-nums">
                  {btn.grade === 1 ? 'En esta sesión' : `${previewDays[btn.grade]} d`}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
