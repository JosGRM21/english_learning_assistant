import { useEffect, useState } from 'react';
import { Bell, Check, Clock, Moon } from 'lucide-react';
import type { NotificationSettings } from '@/core/types/habits';
import { notificationService } from '@/infrastructure/notifications/NotificationService';
import { useDatabase } from '@/shared/hooks/useAppContexts';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { ToggleSwitch } from '@/shared/ui/ToggleSwitch';

export function NotificationsSettingsSection() {
  const { notificationRepo } = useDatabase();
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!notificationRepo) return;
    void notificationRepo.getSettings().then(setSettings);
  }, [notificationRepo]);

  if (!settings) return null;

  const handleSave = async () => {
    if (!notificationRepo) return;
    const updated = await notificationRepo.updateSettings({
      enabled: settings.enabled,
      reminderTime: settings.reminderTime,
      eveningNudgeEnabled: settings.eveningNudgeEnabled,
      eveningNudgeTime: settings.eveningNudgeTime,
      quietHoursStart: settings.quietHoursStart,
      quietHoursEnd: settings.quietHoursEnd,
    });
    setSettings(updated);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleTest = async () => {
    await notificationService.notify({
      title: 'Recordatorio de práctica',
      body: 'Tus notificaciones están funcionando correctamente.',
    });
  };

  const inputClass =
    'h-9 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#2E374D] bg-white dark:bg-[#151A25] text-[13px] text-[#111827] dark:text-[#F1F5F9] tabular-nums transition-colors';

  return (
    <Card padding="lg" className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E5E8EF] dark:border-[#242C3D]">
        <div>
          <h3 className="text-[15px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
            Recordatorios simples
          </h3>
          <p className="text-[12.5px] text-[#4B5563] dark:text-[#CBD5E1] mt-0.5">
            Un recordatorio a hora fija, un aviso suave opcional y tus horas de silencio.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void handleTest()}
          iconLeft={<Bell className="w-3.5 h-3.5 text-[#4F46E5] dark:text-indigo-400" />}
        >
          Probar notificación
        </Button>
      </div>

      <div className="space-y-3.5">
        <div className="p-4 rounded-[10px] bg-[#F8F9FB] dark:bg-[#1C2230] border border-[#E5E8EF] dark:border-[#242C3D] space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-0.5">
              <div className="text-[13.5px] font-medium text-[#111827] dark:text-[#F1F5F9]">
                Recordatorio diario a hora fija
              </div>
              <p className="text-[12.5px] text-[#4B5563] dark:text-[#94A3B8]">
                Te avisa una vez al día si todavía no has practicado.
              </p>
            </div>
            <ToggleSwitch
              checked={settings.enabled}
              onChange={(checked) => setSettings({ ...settings, enabled: checked })}
              ariaLabel="Activar recordatorio diario"
            />
          </div>

          {settings.enabled && (
            <div className="pt-2.5 border-t border-[#E5E8EF]/80 dark:border-[#242C3D] flex items-center gap-2.5 text-[13px] text-[#4B5563] dark:text-[#CBD5E1]">
              <Clock className="w-3.5 h-3.5 text-[#94A3B8]" />
              <span>Hora del recordatorio:</span>
              <input
                type="time"
                value={settings.reminderTime}
                onChange={(e) => setSettings({ ...settings, reminderTime: e.target.value })}
                className={inputClass}
              />
            </div>
          )}
        </div>

        <div className="p-4 rounded-[10px] bg-[#F8F9FB] dark:bg-[#1C2230] border border-[#E5E8EF] dark:border-[#242C3D] space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-0.5">
              <div className="text-[13.5px] font-medium text-[#111827] dark:text-[#F1F5F9]">
                Aviso suave nocturno para días ocupados
              </div>
              <p className="text-[12.5px] text-[#4B5563] dark:text-[#94A3B8]">
                Si llegas al final del día sin actividad, sugiere una sesión rápida de 15 minutos.
              </p>
            </div>
            <ToggleSwitch
              checked={settings.eveningNudgeEnabled}
              onChange={(checked) => setSettings({ ...settings, eveningNudgeEnabled: checked })}
              ariaLabel="Activar aviso nocturno"
            />
          </div>

          {settings.eveningNudgeEnabled && (
            <div className="pt-2.5 border-t border-[#E5E8EF]/80 dark:border-[#242C3D] flex items-center gap-2.5 text-[13px] text-[#4B5563] dark:text-[#CBD5E1]">
              <Clock className="w-3.5 h-3.5 text-[#94A3B8]" />
              <span>Hora del aviso:</span>
              <input
                type="time"
                value={settings.eveningNudgeTime}
                onChange={(e) => setSettings({ ...settings, eveningNudgeTime: e.target.value })}
                className={inputClass}
              />
            </div>
          )}
        </div>

        <div className="p-4 rounded-[10px] bg-[#F8F9FB] dark:bg-[#1C2230] border border-[#E5E8EF] dark:border-[#242C3D] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Moon className="w-4 h-4 text-[#4F46E5] dark:text-indigo-400 mt-0.5 shrink-0" />
            <div>
              <div className="text-[13.5px] font-medium text-[#111827] dark:text-[#F1F5F9]">
                Horas de silencio
              </div>
              <p className="text-[12.5px] text-[#4B5563] dark:text-[#94A3B8]">
                Nunca recibirás notificaciones dentro de esta franja horaria.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[13px] text-[#4B5563] dark:text-[#CBD5E1]">
            <span>De</span>
            <input
              type="time"
              value={settings.quietHoursStart}
              onChange={(e) => setSettings({ ...settings, quietHoursStart: e.target.value })}
              className={inputClass}
            />
            <span>a</span>
            <input
              type="time"
              value={settings.quietHoursEnd}
              onChange={(e) => setSettings({ ...settings, quietHoursEnd: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <Button onClick={() => void handleSave()} iconLeft={saved ? <Check className="w-4 h-4" /> : undefined}>
          {saved ? 'Recordatorios guardados' : 'Guardar recordatorios'}
        </Button>
      </div>
    </Card>
  );
}
