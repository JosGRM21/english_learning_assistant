import React, { useEffect, useState } from 'react';
import { BookmarkPlus, Check } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';
import { useDatabase } from '@/shared/hooks/useAppContexts';
import type { SourceOrigin } from '@/core/types/profile';

export interface QuickCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultOrigin?: SourceOrigin;
  defaultSentence?: string;
  onSaved?: () => void;
}

export function QuickCaptureModal({
  isOpen,
  onClose,
  defaultOrigin = 'MANUAL',
  defaultSentence = '',
  onSaved,
}: QuickCaptureModalProps) {
  const { inboxRepo } = useDatabase();
  const [expression, setExpression] = useState('');
  const [sentence, setSentence] = useState(defaultSentence);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setExpression('');
      setSentence(defaultSentence);
      setSavedToast(false);
    }
  }, [isOpen, defaultSentence]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expression.trim() || !inboxRepo) return;
    setSaving(true);
    try {
      await inboxRepo.addCapture({
        rawExpression: expression.trim(),
        sourceSentence: sentence.trim() || null,
        sourceOrigin: defaultOrigin,
      });
      setSavedToast(true);
      onSaved?.();
      setTimeout(() => {
        onClose();
      }, 450);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Captura rápida"
      subtitle="Guarda una palabra o frase en 2 segundos sin esperar a nadie."
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label className="block text-[12.5px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1.5">
            Expresión o palabra
          </label>
          <input
            autoFocus
            type="text"
            value={expression}
            onChange={(e) => setExpression(e.target.value)}
            placeholder="Ej. figure out, it's worth it..."
            className="w-full h-9.5 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#242C3D] bg-[#F8F9FB] dark:bg-[#1C2230] text-[13.5px] text-[#111827] dark:text-[#F1F5F9] placeholder-[#94A3B8]"
            required
          />
        </div>

        <div>
          <label className="block text-[12.5px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1.5">
            Oración donde la viste o escuchaste <span className="text-[#94A3B8] font-normal">(opcional)</span>
          </label>
          <textarea
            rows={2}
            value={sentence}
            onChange={(e) => setSentence(e.target.value)}
            placeholder="Ej. We need to figure out how to fix this today."
            className="w-full p-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#242C3D] bg-[#F8F9FB] dark:bg-[#1C2230] text-[13.5px] text-[#111827] dark:text-[#F1F5F9] placeholder-[#94A3B8] resize-none"
          />
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className="text-[12px] text-[#94A3B8]">
            Se guarda en tu bandeja para repasar luego.
          </span>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              loading={saving}
              iconLeft={
                savedToast ? (
                  <Check className="w-4 h-4" strokeWidth={1.5} />
                ) : (
                  <BookmarkPlus className="w-4 h-4" strokeWidth={1.5} />
                )
              }
            >
              {savedToast ? 'Guardada' : 'Guardar'}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
