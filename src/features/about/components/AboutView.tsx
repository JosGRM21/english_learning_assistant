import { CheckCircle2, Keyboard, RefreshCw, ShieldCheck } from 'lucide-react';
import { useUpdater } from '@/shared/hooks/useUpdater';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { Badge } from '@/shared/ui/Badge';

function getQuickCaptureKeyLabel(): string {
  if (typeof navigator === 'undefined') return 'Ctrl + Shift + K';
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)
    ? '⌘ + Shift + K'
    : 'Ctrl + Shift + K';
}

export function AboutView() {
  const { status, checkForUpdates, errorMessage } = useUpdater();
  const quickCaptureKey = getQuickCaptureKeyLabel();

  const principles = [
    {
      title: 'Sin grabaciones en disco ni nube',
      description:
        'Tu voz al practicar se mantiene solo de forma temporal en memoria y se borra al salir.',
    },
    {
      title: 'IA bajo tu elección',
      description:
        'Tú decides qué modelo de Gemini usar con tus propias claves gratuitas, sin cambios automáticos en silencio.',
    },
    {
      title: 'Listo sin internet',
      description:
        'Repaso, vocabulario, corrección de errores, práctica oral, plan y progreso funcionan 100% offline.',
    },
  ];

  const shortcuts = [
    { keys: quickCaptureKey, label: 'Captura rápida desde cualquier pantalla' },
    { keys: 'Espacio', label: 'Mostrar respuesta en repaso de tarjetas' },
    { keys: '1 · 2 · 3 · 4', label: 'Calificar tarjeta (Repetir, Difícil, Bueno, Fácil)' },
    { keys: 'R / S', label: 'Repetir audio normal / más despacio' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Acerca de"
        subtitle="Tu espacio personal para dominar el inglés con herramientas 100% gratuitas y privadas."
      />

      {/* Franja superior: Identidad + Actualizaciones */}
      <Card padding="lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-[12px] bg-[#4F46E5] dark:bg-[#6366F1] text-white flex items-center justify-center font-bold text-[16px] shrink-0">
              EN
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-[17px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                  English Learning Assistant
                </h2>
                <Badge tone="indigo">Versión 2.0.0</Badge>
              </div>
              <p className="text-[13.5px] leading-relaxed text-[#4B5563] dark:text-[#94A3B8] max-w-[68ch]">
                Diseñado para aprender con tu propio vocabulario real, practicar escritura natural,
                pulir errores frecuentes del español al inglés y ganar soltura al hablar.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end gap-2 shrink-0 pt-4 md:pt-0 border-t md:border-t-0 border-[#E5E8EF] dark:border-[#242C3D]">
            <Button
              variant="secondary"
              size="sm"
              loading={status === 'checking'}
              onClick={() => void checkForUpdates(true)}
              iconLeft={<RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />}
            >
              Buscar actualizaciones
            </Button>
            <div className="text-[12px] text-[#6B7280] dark:text-[#64748B] flex items-center gap-1.5">
              {status === 'up-to-date' ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                  <span>Versión más reciente instalada.</span>
                </>
              ) : (
                <span>{errorMessage || 'Comprueba mejoras o correcciones nuevas.'}</span>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Dos columnas alineadas en altura */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Privacidad y funcionamiento */}
        <section className="lg:col-span-7 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" strokeWidth={1.75} />
            <h3 className="text-[11.5px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#94A3B8]">
              Privacidad y funcionamiento gratuito
            </h3>
          </div>

          <Card padding="lg" className="flex-1 divide-y divide-[#E5E8EF] dark:divide-[#242C3D]">
            {principles.map((item) => (
              <div key={item.title} className="py-4 first:pt-0 last:pb-0 space-y-1">
                <h4 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                  {item.title}
                </h4>
                <p className="text-[13px] leading-relaxed text-[#4B5563] dark:text-[#94A3B8]">
                  {item.description}
                </p>
              </div>
            ))}
          </Card>
        </section>

        {/* Atajos rápidos */}
        <section className="lg:col-span-5 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Keyboard
              className="w-4 h-4 text-[#4F46E5] dark:text-indigo-400 shrink-0"
              strokeWidth={1.75}
            />
            <h3 className="text-[11.5px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#94A3B8]">
              Atajos rápidos de teclado
            </h3>
          </div>

          <Card padding="lg" className="flex-1 divide-y divide-[#E5E8EF] dark:divide-[#242C3D]">
            {shortcuts.map((s) => (
              <div
                key={s.keys}
                className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
              >
                <span className="text-[13px] text-[#4B5563] dark:text-[#94A3B8]">{s.label}</span>
                <kbd className="inline-block px-2 py-0.5 rounded-[6px] bg-[#F8F9FB] dark:bg-[#1C2230] border border-[#E5E8EF] dark:border-[#2E374D] text-[12px] font-mono font-medium text-[#4F46E5] dark:text-indigo-300 shrink-0">
                  {s.keys}
                </kbd>
              </div>
            ))}
          </Card>
        </section>
      </div>
    </div>
  );
}
