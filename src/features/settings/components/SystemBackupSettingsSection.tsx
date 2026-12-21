import React, { useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { BackupManager, RestoreService } from '@/infrastructure/backup/BackupService';
import { getLocalDateString } from '@/shared/utils/date';
import { isTauri } from '@/shared/utils/platform';
import { useDatabase, useProfile } from '@/shared/hooks/useAppContexts';
import { useAutostart } from '../hooks/useAutostart';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { ToggleSwitch } from '@/shared/ui/ToggleSwitch';

export function SystemBackupSettingsSection() {
  const { db } = useDatabase();
  const { refreshProfile } = useProfile();
  const { isAutostartEnabled, isAvailable: autostartAvailable, toggleAutostart } = useAutostart();

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleExport = async () => {
    if (!db) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const mgr = new BackupManager();
      const backup = await mgr.exportDatabase(db);
      const json = mgr.serialize(backup);
      const filename = `english-assistant-backup-${getLocalDateString()}.json`;

      if (isTauri()) {
        const { save } = await import('@tauri-apps/plugin-dialog');
        const { writeTextFile } = await import('@tauri-apps/plugin-fs');
        const path = await save({ defaultPath: filename, filters: [{ name: 'JSON', extensions: ['json'] }] });
        if (path) {
          await writeTextFile(path, json);
          setStatusMsg('Copia de seguridad guardada correctamente.');
        }
      } else {
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        setStatusMsg('Copia de seguridad descargada.');
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'No se pudo exportar.');
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !db) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const text = await file.text();
      const mgr = new BackupManager();
      const parsed = mgr.parse(text);
      await new RestoreService().restoreDatabase(db, parsed);
      await refreshProfile();
      setStatusMsg('Respaldo restaurado correctamente.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'El archivo no tiene un formato válido.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-4">
      {autostartAvailable && (
        <Card padding="lg">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Iniciar con el sistema
              </div>
              <div className="text-[12.5px] text-[#4B5563] dark:text-[#CBD5E1]">
                Mantiene los recordatorios listos en segundo plano al encender tu equipo.
              </div>
            </div>
            <ToggleSwitch
              checked={isAutostartEnabled}
              onChange={(checked) => void toggleAutostart(checked)}
              ariaLabel="Iniciar con el sistema"
            />
          </div>
        </Card>
      )}

      <Card padding="lg" className="space-y-3">
        <div>
          <h3 className="text-[15px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
            Copia de seguridad local
          </h3>
          <p className="text-[12.5px] text-[#4B5563] dark:text-[#CBD5E1]">
            Exporta o restaura todo tu vocabulario, errores, textos y progreso en un archivo JSON.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            loading={busy}
            onClick={() => void handleExport()}
            iconLeft={<Download className="w-4 h-4" strokeWidth={1.5} />}
          >
            Exportar copia de seguridad
          </Button>

          <label className="inline-flex items-center gap-2 h-9 px-4 rounded-[8px] border border-[#E5E8EF] dark:border-[#2E374D] bg-white dark:bg-[#1C2230] text-[13.5px] font-medium text-[#111827] dark:text-[#F1F5F9] cursor-pointer hover:bg-[#F8F9FB] dark:hover:bg-[#242C3D] transition-colors">
            <Upload className="w-4 h-4" strokeWidth={1.5} />
            <span>Restaurar desde archivo</span>
            <input type="file" accept=".json" onChange={(e) => void handleImportFile(e)} className="hidden" />
          </label>
        </div>

        {statusMsg && <p className="text-[13px] text-[#4F46E5] dark:text-indigo-300 font-medium">{statusMsg}</p>}
      </Card>
    </div>
  );
}
