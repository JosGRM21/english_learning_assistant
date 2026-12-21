import { Download, RefreshCw } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';
import { ProgressBar } from './ProgressBar';
import type { UpdateInfo, UpdateStatus } from '@/shared/hooks/useUpdater';

export interface UpdateModalProps {
  isOpen: boolean;
  status: UpdateStatus;
  updateInfo: UpdateInfo | null;
  downloadProgress: number;
  errorMessage: string | null;
  onConfirmUpdate: () => void;
  onClose: () => void;
}

export function UpdateModal({
  isOpen,
  status,
  updateInfo,
  downloadProgress,
  errorMessage,
  onConfirmUpdate,
  onClose,
}: UpdateModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={updateInfo ? `Nueva versión ${updateInfo.version} disponible` : 'Actualización disponible'}
      subtitle={
        updateInfo
          ? `Tu versión actual es ${updateInfo.currentVersion}`
          : 'Hay una mejora lista para instalar'
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={status === 'downloading'}>
            Más tarde
          </Button>
          {status === 'available' && (
            <Button onClick={onConfirmUpdate} iconLeft={<Download className="w-4 h-4" strokeWidth={1.5} />}>
              Descargar e instalar
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-3 text-[13.5px] text-[#4B5563] dark:text-[#CBD5E1]">
        {updateInfo?.body && (
          <div className="p-3.5 rounded-[8px] bg-[#F8F9FB] dark:bg-[#1C2230] border border-[#E5E8EF] dark:border-[#242C3D] whitespace-pre-wrap text-[13px]">
            {updateInfo.body}
          </div>
        )}

        {status === 'downloading' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[12.5px] tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-[#111827] dark:text-[#F1F5F9] font-medium">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#4F46E5]" />
                Descargando actualización...
              </span>
              <span>{downloadProgress}%</span>
            </div>
            <ProgressBar value={downloadProgress} />
          </div>
        )}

        {status === 'downloaded' && (
          <p className="text-[#047857] dark:text-[#6EE7B7] font-medium">
            Actualización lista. Reiniciando la aplicación...
          </p>
        )}

        {errorMessage && (
          <p className="text-[#B91C1C] dark:text-[#FCA5A5] text-[13px]">{errorMessage}</p>
        )}
      </div>
    </Modal>
  );
}
