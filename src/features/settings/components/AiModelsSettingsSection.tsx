import React, { useEffect, useState } from 'react';
import { ChevronDown, KeyRound, Plus, Trash2 } from 'lucide-react';
import { useAiGateway } from '@/shared/hooks/useAppContexts';
import type { ApiKeyQuotaSummary, ReasoningLevel } from '@/core/types/ai';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { Badge } from '@/shared/ui/Badge';

export function AiModelsSettingsSection() {
  const { orchestrator, defaultModel, modelCatalog, setDefaultModel, setModelCatalog } =
    useAiGateway();

  const [summaries, setSummaries] = useState<ApiKeyQuotaSummary[]>(() =>
    orchestrator.getAllKeyQuotaSummaries(),
  );
  const [keyLabel, setKeyLabel] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [newModelId, setNewModelId] = useState('');
  const [newModelLabel, setNewModelLabel] = useState('');
  const [newModelDaily, setNewModelDaily] = useState(20);
  const [newModelReasoning, setNewModelReasoning] = useState<ReasoningLevel | ''>('');

  useEffect(() => {
    const refresh = () => setSummaries(orchestrator.getAllKeyQuotaSummaries());
    refresh();
    return orchestrator.subscribe(refresh);
  }, [orchestrator]);

  const handleAddKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (!secretKey.trim()) return;
    const raw = secretKey.trim();
    const masked = raw.length > 8 ? `${raw.slice(0, 4)}...${raw.slice(-4)}` : '••••';
    orchestrator.addApiKey({
      id: `key_${Date.now()}`,
      label: keyLabel.trim() || `Clave ${summaries.length + 1}`,
      secretKey: raw,
      maskedKey: masked,
      isActive: true,
      isPrimary: summaries.length === 0,
    });
    setKeyLabel('');
    setSecretKey('');
  };

  const handleAddModel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newModelId.trim()) return;
    const entry = {
      id: newModelId.trim(),
      label: newModelLabel.trim() || newModelId.trim(),
      rpmLimit: 5,
      dailyLimit: Math.max(1, newModelDaily),
      ...(newModelReasoning ? { reasoningLevel: newModelReasoning } : {}),
    };
    setModelCatalog([...modelCatalog.filter((m) => m.id !== entry.id), entry]);
    setDefaultModel(entry.id);
    setNewModelId('');
    setNewModelLabel('');
    setNewModelReasoning('');
  };

  const handleReasoningChange = (modelId: string, value: string) => {
    const level = value ? (value as ReasoningLevel) : undefined;
    setModelCatalog(
      modelCatalog.map((m) =>
        m.id === modelId ? { ...m, reasoningLevel: level } : m,
      ),
    );
  };

  return (
    <div className="space-y-4">
      <Card padding="lg" className="space-y-4">
        <div>
          <h3 className="text-[15px] font-semibold">Modelo elegido de Google Gemini</h3>
          <p className="text-[12.5px] text-[#4B5563] dark:text-[#94A3B8]">
            Control manual estricto: la app usa siempre el modelo que elijas aquí y nunca lo cambia sin avisarte.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {modelCatalog.map((m) => {
            const active = m.id === defaultModel;
            return (
              <div
                key={m.id}
                className={`p-3 rounded-[8px] border flex items-center justify-between gap-2 ${
                  active
                    ? 'border-[#4F46E5] dark:border-indigo-400 bg-[#EEF2FF]/70 dark:bg-indigo-500/18'
                    : 'border-[#E5E8EF] dark:border-[#242C3D]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setDefaultModel(m.id)}
                  className="text-left flex-1 cursor-pointer"
                >
                  <div className="text-[13.5px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                    {m.label}
                  </div>
                  <div className="text-[11.5px] text-[#4B5563] dark:text-[#94A3B8] tabular-nums">
                    {m.id} · {m.dailyLimit}/día
                  </div>
                </button>
                <div className="flex items-center gap-1.5">
                  <div className="relative">
                    <select
                      aria-label={`Nivel de razonamiento para ${m.label}`}
                      value={m.reasoningLevel ?? ''}
                      onChange={(e) => handleReasoningChange(m.id, e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      className="appearance-none h-7 pl-2.5 pr-7 rounded-[6px] border border-[#E5E8EF] dark:border-[#252B3B] bg-white dark:bg-[#131620] text-[11.5px] text-[#4B5563] dark:text-[#CBD5E1] cursor-pointer"
                    >
                      <option value="">Por defecto</option>
                      <option value="LOW">Bajo</option>
                      <option value="MEDIUM">Mediano</option>
                      <option value="HIGH">Alto</option>
                    </select>
                    <ChevronDown
                      className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2"
                      strokeWidth={1.75}
                    />
                  </div>
                  {modelCatalog.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setModelCatalog(modelCatalog.filter((x) => x.id !== m.id))
                      }
                      className="p-1 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                      aria-label="Quitar modelo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <form onSubmit={handleAddModel} className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-2">
          <input
            type="text"
            value={newModelId}
            onChange={(e) => setNewModelId(e.target.value)}
            placeholder="ID modelo (ej. gemini-2.5-flash)"
            className="sm:col-span-2 h-9 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#252B3B] bg-[#F8F9FB] dark:bg-[#131620] text-[12.5px]"
          />
          <input
            type="number"
            min={1}
            value={newModelDaily}
            onChange={(e) => setNewModelDaily(Number(e.target.value))}
            placeholder="Límite/día"
            className="h-9 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#252B3B] bg-[#F8F9FB] dark:bg-[#131620] text-[12.5px] tabular-nums"
          />
          <div className="relative">
            <select
              aria-label="Nivel de razonamiento del nuevo modelo"
              value={newModelReasoning}
              onChange={(e) => setNewModelReasoning(e.target.value as ReasoningLevel | '')}
              className="w-full appearance-none h-9 pl-2.5 pr-8 rounded-[8px] border border-[#E5E8EF] dark:border-[#252B3B] bg-[#F8F9FB] dark:bg-[#131620] text-[12.5px] cursor-pointer"
            >
              <option value="">Razonamiento: defecto</option>
              <option value="LOW">Bajo</option>
              <option value="MEDIUM">Mediano</option>
              <option value="HIGH">Alto</option>
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
              strokeWidth={1.75}
            />
          </div>
          <Button type="submit" size="sm" variant="secondary" iconLeft={<Plus className="w-3.5 h-3.5" />}>
            Añadir modelo
          </Button>
        </form>
      </Card>

      <Card padding="lg" className="space-y-4">
        <div>
          <h3 className="text-[15px] font-semibold">Tus claves API gratuitas</h3>
          <p className="text-[12.5px] text-[#4B5563] dark:text-[#94A3B8]">
            Si agregas más de una clave, rotan automáticamente dentro del mismo modelo elegido cuando alguna llega al límite.
          </p>
        </div>

        <form onSubmit={handleAddKey} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input
            type="text"
            value={keyLabel}
            onChange={(e) => setKeyLabel(e.target.value)}
            placeholder="Etiqueta (ej. Personal)"
            className="h-9 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#252B3B] bg-[#F8F9FB] dark:bg-[#131620] text-[13px]"
          />
          <input
            type="password"
            required
            value={secretKey}
            onChange={(e) => setSecretKey(e.target.value)}
            placeholder="AIza..."
            className="sm:col-span-2 h-9 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#252B3B] bg-[#F8F9FB] dark:bg-[#131620] text-[13px]"
          />
          <Button type="submit" size="sm" iconLeft={<KeyRound className="w-3.5 h-3.5" />}>
            Guardar clave
          </Button>
        </form>

        {summaries.length > 0 && (
          <div className="divide-y divide-[#E5E8EF] dark:divide-[#252B3B]">
            {summaries.map((s) => (
              <div
                key={s.apiKey.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px]"
              >
                <div className="flex items-center gap-2">
                  <span className="font-medium">{s.apiKey.label}</span>
                  <span className="text-[#94A3B8] font-mono text-[12px]">{s.apiKey.maskedKey}</span>
                  {s.apiKey.isPrimary && <Badge tone="indigo">Principal</Badge>}
                  <Badge tone={s.apiKey.isActive ? 'success' : 'neutral'}>
                    {s.apiKey.isActive ? 'Activa' : 'Pausada'}
                  </Badge>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[12px] text-[#4B5563] dark:text-[#CBD5E1] tabular-nums">
                    Hoy ({defaultModel}): {s.modelBreakdown[defaultModel] ?? 0} peticiones
                  </span>
                  {!s.apiKey.isPrimary && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => orchestrator.setPrimaryApiKey(s.apiKey.id)}
                    >
                      Hacer principal
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => orchestrator.toggleApiKey(s.apiKey.id)}
                  >
                    {s.apiKey.isActive ? 'Pausar' : 'Activar'}
                  </Button>
                  <button
                    type="button"
                    onClick={() => orchestrator.removeApiKey(s.apiKey.id)}
                    className="p-1 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                    aria-label="Eliminar clave"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
