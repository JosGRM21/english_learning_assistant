import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { CefrLevel, SourceOrigin } from '@/core/types/profile';
import type { PartOfSpeech, VocabWithExamples } from '@/core/types/vocab';
import { useAiGateway, useDatabase, useProfile } from '@/shared/hooks/useAppContexts';
import { Modal } from '@/shared/ui/Modal';
import { Button } from '@/shared/ui/Button';

export interface VocabEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingVault: VocabWithExamples[];
  initialWord?: string;
  initialSentence?: string;
  initialOrigin?: SourceOrigin;
  onSaved: (vocabId: string) => void;
  onOpenAiSettings?: () => void;
}

export function VocabEditorModal({
  isOpen,
  onClose,
  existingVault,
  initialWord = '',
  initialSentence = '',
  initialOrigin = 'MANUAL',
  onSaved,
  onOpenAiSettings,
}: VocabEditorModalProps) {
  const { vocabRepo } = useDatabase();
  const { aiGateway, hasActiveKey } = useAiGateway();
  const { profile } = useProfile();

  const [word, setWord] = useState(initialWord);
  const [sourceSentence, setSourceSentence] = useState(initialSentence);
  const [translationEs, setTranslationEs] = useState('');
  const [definitionEn, setDefinitionEn] = useState('');
  const [sentenceEs, setSentenceEs] = useState('');
  const [partOfSpeech, setPartOfSpeech] = useState<PartOfSpeech>('CHUNK');
  const [cefrLevel, setCefrLevel] = useState<CefrLevel>(profile?.currentCefr ?? 'B1');
  const [isIrregularVerb, setIsIrregularVerb] = useState(false);
  const [irregularPast, setIrregularPast] = useState('');
  const [irregularParticiple, setIrregularParticiple] = useState('');
  const [practicalNoteEs, setPracticalNoteEs] = useState('');
  const [collocationsRaw, setCollocationsRaw] = useState('');
  const [ipa, setIpa] = useState('');
  const [enriching, setEnriching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setWord(initialWord);
      setSourceSentence(initialSentence);
      setTranslationEs('');
      setDefinitionEn('');
      setSentenceEs('');
      setPartOfSpeech('CHUNK');
      setCefrLevel(profile?.currentCefr ?? 'B1');
      setIsIrregularVerb(false);
      setIrregularPast('');
      setIrregularParticiple('');
      setPracticalNoteEs('');
      setCollocationsRaw('');
      setIpa('');
      setErrorMsg(null);
    }
  }, [isOpen, initialWord, initialSentence, profile]);

  const duplicateMatch = existingVault.find(
    (v) => v.word.trim().toLowerCase() === word.trim().toLowerCase() && word.trim().length > 0,
  );

  const handleEnrichAi = async () => {
    if (!word.trim()) return;
    setEnriching(true);
    setErrorMsg(null);
    try {
      const res = await aiGateway.lookupVocabWord(word.trim(), sourceSentence.trim() || undefined);
      setWord(res.word);
      setPartOfSpeech(res.part_of_speech);
      setCefrLevel(res.cefr_level);
      setTranslationEs(res.translation_es);
      setDefinitionEn(res.definition_en);
      setIpa(res.ipa_general_american);
      setIsIrregularVerb(res.is_irregular_verb);
      setIrregularPast(res.irregular_forms?.past ?? '');
      setIrregularParticiple(res.irregular_forms?.participle ?? '');
      setPracticalNoteEs(res.practical_note_es ?? '');
      setCollocationsRaw(res.collocations.join(', '));
      setSourceSentence(res.primary_example.sentence_en);
      setSentenceEs(res.primary_example.sentence_es);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo completar con IA.');
    } finally {
      setEnriching(false);
    }
  };

  const handleAddExampleToExisting = async () => {
    if (!duplicateMatch || !vocabRepo || !sourceSentence.trim()) return;
    setSaving(true);
    try {
      await vocabRepo.addContextExample(duplicateMatch.id, {
        sentenceEn: sourceSentence.trim(),
        sentenceEs: sentenceEs.trim() || duplicateMatch.translationEs,
        clozeTarget: duplicateMatch.word,
        cefrLevel: duplicateMatch.cefrLevel,
      });
      onSaved(duplicateMatch.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vocabRepo || !word.trim() || !translationEs.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const created = await vocabRepo.createVocabWithCard({
        word: word.trim(),
        partOfSpeech,
        definitionEn: definitionEn.trim() || translationEs.trim(),
        translationEs: translationEs.trim(),
        ipaGeneralAmerican: ipa.trim(),
        cefrLevel,
        isIrregularVerb,
        irregularForms:
          isIrregularVerb && irregularPast.trim() && irregularParticiple.trim()
            ? {
                base: word.trim(),
                past: irregularPast.trim(),
                participle: irregularParticiple.trim(),
              }
            : null,
        practicalNoteEs: practicalNoteEs.trim() || null,
        collocations: collocationsRaw
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean)
          .slice(0, 2),
        sourceOrigin: initialOrigin,
        examples: sourceSentence.trim()
          ? [
              {
                sentenceEn: sourceSentence.trim(),
                sentenceEs: sentenceEs.trim() || translationEs.trim(),
                clozeTarget: word.trim(),
                cefrLevel,
              },
            ]
          : [],
      });
      onSaved(created.id);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Añadir expresión personal"
      subtitle="Solo guardamos el significado exacto de tu contexto para evitar confusiones."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <label className="block text-[12.5px] font-medium mb-1">Palabra o expresión</label>
            <input
              type="text"
              required
              value={word}
              onChange={(e) => setWord(e.target.value)}
              placeholder="Ej. figure out"
              className="w-full h-9 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#252B3B] bg-[#F8F9FB] dark:bg-[#131620] text-[13.5px]"
            />
          </div>
          {hasActiveKey && (
            <Button
              type="button"
              variant="soft"
              loading={enriching}
              onClick={handleEnrichAi}
              iconLeft={<Sparkles className="w-3.5 h-3.5" strokeWidth={1.5} />}
            >
              Completar con IA
            </Button>
          )}
        </div>

        {duplicateMatch && (
          <div className="p-3 rounded-[8px] bg-[#FEF3C7]/60 dark:bg-amber-500/12 border border-[#F59E0B]/30 dark:border-amber-400/25 text-[12.5px] space-y-2">
            <p className="font-medium text-[#111827] dark:text-[#F1F5F9]">
              Ya tienes &ldquo;{duplicateMatch.word}&rdquo; en tu vocabulario ({duplicateMatch.translationEs}).
            </p>
            {sourceSentence.trim() && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={saving}
                onClick={handleAddExampleToExisting}
              >
                Añadir esta nueva oración de ejemplo
              </Button>
            )}
          </div>
        )}

        <div>
          <label className="block text-[12.5px] font-medium mb-1">
            Oración real donde la encontraste
          </label>
          <textarea
            rows={2}
            value={sourceSentence}
            onChange={(e) => setSourceSentence(e.target.value)}
            placeholder="Ej. We need to figure out how to solve this."
            className="w-full p-2.5 rounded-[8px] border border-[#E5E8EF] dark:border-[#252B3B] bg-[#F8F9FB] dark:bg-[#131620] text-[13px] resize-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[12.5px] font-medium mb-1">Significado en español</label>
            <input
              type="text"
              required
              value={translationEs}
              onChange={(e) => setTranslationEs(e.target.value)}
              placeholder="Ej. descifrar, encontrar la solución"
              className="w-full h-9 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#252B3B] bg-[#F8F9FB] dark:bg-[#131620] text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12.5px] font-medium mb-1">Traducción de la oración</label>
            <input
              type="text"
              value={sentenceEs}
              onChange={(e) => setSentenceEs(e.target.value)}
              placeholder="Opcional"
              className="w-full h-9 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#252B3B] bg-[#F8F9FB] dark:bg-[#131620] text-[13px]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[12.5px] font-medium mb-1">
            Nota práctica <span className="text-[#94A3B8] font-normal">(solo si tiene trampa, opcional)</span>
          </label>
          <input
            type="text"
            value={practicalNoteEs}
            onChange={(e) => setPracticalNoteEs(e.target.value)}
            placeholder="Ej. 'actually' significa 'en realidad', no 'actualmente'"
            className="w-full h-9 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#252B3B] bg-[#F8F9FB] dark:bg-[#131620] text-[13px]"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-[12.5px] text-[#4B5563] dark:text-[#CBD5E1] cursor-pointer">
          <input
            type="checkbox"
            checked={isIrregularVerb}
            onChange={(e) => setIsIrregularVerb(e.target.checked)}
            className="rounded-[4px]"
          />
          <span>Es un verbo irregular (guardar sus 3 formas)</span>
        </label>

        {isIrregularVerb && (
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={irregularPast}
              onChange={(e) => setIrregularPast(e.target.value)}
              placeholder="Pasado (ej. chose)"
              className="h-9 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#242C3D] bg-[#F8F9FB] dark:bg-[#1C2230] text-[13px] text-[#111827] dark:text-[#F1F5F9]"
            />
            <input
              type="text"
              value={irregularParticiple}
              onChange={(e) => setIrregularParticiple(e.target.value)}
              placeholder="Participio (ej. chosen)"
              className="h-9 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#242C3D] bg-[#F8F9FB] dark:bg-[#1C2230] text-[13px] text-[#111827] dark:text-[#F1F5F9]"
            />
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-[8px] bg-[#FEE2E2] dark:bg-rose-500/15 border border-transparent dark:border-rose-400/25 text-[#B91C1C] dark:text-rose-300 text-[12.5px] flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            {onOpenAiSettings && (
              <Button type="button" size="sm" variant="secondary" onClick={onOpenAiSettings}>
                Configurar IA
              </Button>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={saving}>
            Guardar expresión
          </Button>
        </div>
      </form>
    </Modal>
  );
}
