import { useCallback, useEffect, useState } from 'react';
import { Settings } from 'lucide-react';
import {
  StudyPlanGenerator,
  type StudyPlanLiveCounts,
} from '@/core/study-plan/StudyPlanGenerator';
import { useDatabase, useProfile } from '@/shared/hooks/useAppContexts';
import type { NavigationPayload } from '@/shared/constants/app-tabs';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { ToggleSwitch } from '@/shared/ui/ToggleSwitch';

export interface StudyPlanViewProps {
  onNavigate: (payload: NavigationPayload) => void;
}

interface PlanRowProps {
  title: string;
  meta: string;
  description: string;
  statusNote?: string | null;
  statusTone?: 'muted' | 'active';
  actionLabel?: string;
  onAction?: () => void;
}

function PlanRow({
  title,
  meta,
  description,
  statusNote,
  statusTone = 'muted',
  actionLabel,
  onAction,
}: PlanRowProps) {
  return (
    <div className="py-4 first:pt-0 last:pb-0 space-y-1">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">{title}</h3>
        <span className="text-[12px] text-[#6B7280] dark:text-[#94A3B8] tabular-nums shrink-0">
          {meta}
        </span>
      </div>
      <p className="text-[13px] leading-relaxed text-[#4B5563] dark:text-[#94A3B8]">
        {description}
      </p>
      {(statusNote || (actionLabel && onAction)) && (
        <div className="flex items-center justify-between gap-4 pt-1">
          <span
            className={`text-[12px] ${
              statusTone === 'active'
                ? 'text-[#4F46E5] dark:text-indigo-300 font-medium'
                : 'text-[#6B7280] dark:text-[#64748B]'
            }`}
          >
            {statusNote ?? ''}
          </span>
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="text-[12.5px] font-medium text-[#4F46E5] dark:text-indigo-300 hover:underline shrink-0 cursor-pointer"
            >
              {actionLabel} →
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function StudyPlanView({ onNavigate }: StudyPlanViewProps) {
  const { cardRepo, errorRepo, inboxRepo } = useDatabase();
  const { profile, isMinimumViableDay, setMinimumViableDay } = useProfile();

  const [liveCounts, setLiveCounts] = useState<StudyPlanLiveCounts | undefined>(undefined);

  const loadLiveCounts = useCallback(async () => {
    if (!cardRepo || !errorRepo || !inboxRepo) return;
    const now = new Date();
    const [cards, patterns, pendingInboxCount] = await Promise.all([
      cardRepo.listAllCards(),
      errorRepo.listPatterns(),
      inboxRepo.countPending(),
    ]);

    const activeCards = cards.filter((c) => !c.isSuspended);
    const dueReviewCount = activeCards.filter(
      (c) => c.state !== 'NEW' && new Date(c.scheduledFor).getTime() <= now.getTime(),
    ).length;
    const newCardCount = activeCards.filter((c) => c.state === 'NEW').length;

    const activePatterns = patterns.filter((p) => p.status === 'ACTIVE');
    const dueErrorCount = activePatterns.filter(
      (p) => new Date(p.scheduledFor).getTime() <= now.getTime(),
    ).length;

    setLiveCounts({
      dueReviewCount,
      newCardCount,
      dueErrorCount,
      activeErrorCount: activePatterns.length,
      pendingInboxCount,
    });
  }, [cardRepo, errorRepo, inboxRepo]);

  useEffect(() => {
    void loadLiveCounts();
  }, [loadLiveCounts]);

  if (!profile) return null;

  const guide = StudyPlanGenerator.buildTextualGuide(profile, liveCounts);

  const pendingCardsTotal = liveCounts
    ? Math.min(liveCounts.dueReviewCount, profile.srsDailyReviewCap) +
      Math.min(liveCounts.newCardCount, profile.srsNewCardsCap)
    : null;

  const hasPendingCards = pendingCardsTotal !== null && pendingCardsTotal > 0;
  const reviewStatusNote = (() => {
    if (!liveCounts || pendingCardsTotal === null) return null;
    if (pendingCardsTotal === 0) return 'Sin tarjetas pendientes hoy.';
    return `Hoy: ${pendingCardsTotal} ${pendingCardsTotal === 1 ? 'tarjeta lista' : 'tarjetas listas'} (~${guide.estimatedReviewMinutesNow ?? 1} min).`;
  })();

  const hasDueErrors = Boolean(liveCounts && liveCounts.dueErrorCount > 0);
  const errorStatusNote = (() => {
    if (!liveCounts) return null;
    if (liveCounts.activeErrorCount === 0) return 'Sin errores activos hoy.';
    if (liveCounts.dueErrorCount === 0) return 'Tienes errores activos, pero ninguno toca hoy.';
    return `Hoy: ${liveCounts.dueErrorCount} ${liveCounts.dueErrorCount === 1 ? 'error listo' : 'errores listos'}.`;
  })();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plan de Estudio"
        subtitle={`${profile.currentCefr} → ${profile.targetCefr} · ${guide.focusLabelEs}`}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onNavigate({ tab: 'settings', settingsSection: 'profile' })}
            iconLeft={<Settings className="w-3.5 h-3.5" strokeWidth={1.5} />}
          >
            Editar en Perfil
          </Button>
        }
      />

      {/* Franja superior unificada de tiempos + switch de día ocupado */}
      <Card padding="md">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-0 sm:divide-x divide-[#E5E8EF] dark:divide-[#242C3D]">
          <div className="sm:pr-6">
            <div className="text-[12px] text-[#6B7280] dark:text-[#94A3B8]">Entre semana</div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-[19px] font-semibold text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                {profile.dailyBudgetMinutes} min
              </span>
              <span className="text-[12px] text-[#6B7280] dark:text-[#64748B]">en la app</span>
            </div>
          </div>

          <div className="sm:px-6">
            <div className="text-[12px] text-[#6B7280] dark:text-[#94A3B8]">Fin de semana</div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-[19px] font-semibold text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                {profile.weekendBudgetMinutes} min
              </span>
              <span className="text-[12px] text-[#6B7280] dark:text-[#64748B]">en la app</span>
            </div>
          </div>

          <div className="sm:pl-6 flex items-center justify-between gap-4">
            <div>
              <div className="text-[12px] text-[#6B7280] dark:text-[#94A3B8]">Modo día ocupado</div>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="text-[19px] font-semibold text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                  {profile.minimumViableMinutes} min
                </span>
                <span className="text-[12px] text-[#6B7280] dark:text-[#64748B]">
                  {isMinimumViableDay ? 'activo hoy' : 'mínimo'}
                </span>
              </div>
            </div>
            <ToggleSwitch
              checked={isMinimumViableDay}
              onChange={setMinimumViableDay}
              ariaLabel="Activar modo día ocupado"
            />
          </div>
        </div>
      </Card>

      {/* Dos columnas perfectamente alineadas en altura */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Columna izquierda: Dentro de la app */}
        <section className="lg:col-span-7 flex flex-col gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[11.5px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#94A3B8]">
              Dentro de la aplicación
            </h2>
            <p className="text-[13px] text-[#6B7280] dark:text-[#64748B]">
              Actividades cubiertas por el tiempo de tu perfil.
            </p>
          </div>

          <Card padding="lg" className="flex-1 flex flex-col divide-y divide-[#E5E8EF] dark:divide-[#242C3D]">
            <PlanRow
              title="Repaso de tarjetas"
              meta={`Máx. ${guide.maxReviewMinutes} min/día`}
              description={`Solo si tienes tarjetas pendientes. Depende de cuántas haya hoy, con un límite de ${profile.srsDailyReviewCap} repasos y ${profile.srsNewCardsCap} nuevas al día.`}
              statusNote={reviewStatusNote}
              statusTone={hasPendingCards ? 'active' : 'muted'}
              actionLabel={hasPendingCards ? 'Repasar' : undefined}
              onAction={hasPendingCards ? () => onNavigate({ tab: 'vocab_srs' }) : undefined}
            />

            <PlanRow
              title="Corrección de errores"
              meta={`Máx. ${guide.maxErrorExercises} ejercicios · ~${guide.maxErrorMinutes} min`}
              description="Solo aplica si se detectan errores en tus prácticas. Si no hay ninguno activo, este paso se omite."
              statusNote={errorStatusNote}
              statusTone={hasDueErrors ? 'active' : 'muted'}
              actionLabel={hasDueErrors ? 'Practicar' : undefined}
              onAction={hasDueErrors ? () => onNavigate({ tab: 'error_correction' }) : undefined}
            />

            <PlanRow
              title="Práctica de escritura"
              meta={`L · Mi · V · ~${guide.writingMinutes} min`}
              description={
                profile.currentCefr === 'A1' || profile.currentCefr === 'A2'
                  ? 'Escribe frases cortas sobre tu día o algo sencillo que hayas visto.'
                  : 'Resume o reacciona en inglés a algo que viste, leíste o escuchaste.'
              }
            />

            <PlanRow
              title="Práctica oral"
              meta={`Ma · J · S · ~${guide.oralMinutes} min`}
              description="Alterna con escritura usando el ejercicio 4-3-2 o imitación por bloques para ganar soltura."
            />
          </Card>
        </section>

        {/* Columna derecha: Fuera de la app */}
        <section className="lg:col-span-5 flex flex-col gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[11.5px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#94A3B8]">
              Fuera de la aplicación
            </h2>
            <p className="text-[13px] text-[#6B7280] dark:text-[#64748B]">
              Referencia flexible, sin cronómetro ni registro.
            </p>
          </div>

          <Card padding="lg" className="flex-1 flex flex-col justify-between gap-6">
            <div className="divide-y divide-[#E5E8EF] dark:divide-[#242C3D]">
              <PlanRow
                title="Exposición real"
                meta="A tu ritmo"
                description="Series, películas, podcasts, videos o libros en inglés acordes a tu nivel e intereses."
              />

              <PlanRow
                title="Conversación real"
                meta="Cuando puedas"
                description="Habla con personas reales o herramientas externas de voz priorizando darte a entender sin traducir palabra por palabra."
              />
            </div>

            <div className="pt-4 border-t border-[#E5E8EF] dark:border-[#242C3D] space-y-1">
              <div className="text-[12.5px] font-medium text-[#374151] dark:text-[#CBD5E1]">
                Cómo conectarlo con la app
              </div>
              <p className="text-[12.5px] leading-relaxed text-[#6B7280] dark:text-[#64748B]">
                Guarda frases útiles al vuelo con Captura rápida (Ctrl+Shift+K) o usa lo que viste
                como tema en Práctica de escritura.
              </p>
            </div>
          </Card>
        </section>
      </div>
    </div>
  );
}
