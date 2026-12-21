import { useState } from 'react';
import { BookMarked, Plus, Search } from 'lucide-react';
import { MASTERY_STATUS_LABELS, type MasteryStatus, type VocabWithExamples } from '@/core/types/vocab';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { EmptyState } from '@/shared/ui/EmptyState';
import { VocabItemCard } from './VocabItemCard';
import { VocabEditorModal } from './VocabEditorModal';

export interface VocabVaultViewProps {
  items: VocabWithExamples[];
  onDelete: (id: string) => void;
  onRefresh: () => void;
  onOpenAiSettings?: () => void;
}

export function VocabVaultView({
  items,
  onDelete,
  onRefresh,
  onOpenAiSettings,
}: VocabVaultViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<MasteryStatus | 'ALL'>('ALL');
  const [editorOpen, setEditorOpen] = useState(false);

  const filtered = items.filter((item) => {
    const matchesStatus = statusFilter === 'ALL' || item.masteryStatus === statusFilter;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      item.word.toLowerCase().includes(q) ||
      item.translationEs.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  return (
    <div className="space-y-4">
      <Card padding="sm" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2"
            strokeWidth={1.5}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar en tus expresiones personales..."
            className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#242C3D] bg-[#F8F9FB] dark:bg-[#1C2230] text-[13px] text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#94A3B8]"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as MasteryStatus | 'ALL')}
            className="h-9 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#242C3D] bg-[#F8F9FB] dark:bg-[#1C2230] text-[13px] text-[#111827] dark:text-[#F1F5F9]"
          >
            <option value="ALL">Todos los estados ({items.length})</option>
            {(Object.keys(MASTERY_STATUS_LABELS) as MasteryStatus[]).map((st) => (
              <option key={st} value={st}>
                {MASTERY_STATUS_LABELS[st]}
              </option>
            ))}
          </select>

          <Button
            size="sm"
            onClick={() => setEditorOpen(true)}
            iconLeft={<Plus className="w-3.5 h-3.5" strokeWidth={1.5} />}
          >
            Añadir
          </Button>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<BookMarked className="w-5 h-5" strokeWidth={1.5} />}
          title={items.length === 0 ? 'Tu vocabulario empieza vacío por diseño' : 'Sin coincidencias'}
          description={
            items.length === 0
              ? 'Guarda solo expresiones que veas o escuches en contextos reales. Así recordarás mucho más rápido y sin listas genéricas.'
              : 'Prueba con otro término o limpia el filtro.'
          }
          action={
            items.length === 0 ? (
              <Button onClick={() => setEditorOpen(true)} iconLeft={<Plus className="w-4 h-4" />}>
                Añadir mi primera expresión
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {filtered.map((item) => (
            <VocabItemCard key={item.id} item={item} onDelete={onDelete} />
          ))}
        </div>
      )}

      <VocabEditorModal
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        existingVault={items}
        onSaved={() => onRefresh()}
        onOpenAiSettings={onOpenAiSettings}
      />
    </div>
  );
}
