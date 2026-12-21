import { useEffect, useState } from 'react';
import type { SettingsSection } from '@/core/types/navigation';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { ProfileSettingsSection } from './ProfileSettingsSection';
import { AiModelsSettingsSection } from './AiModelsSettingsSection';
import { NotificationsSettingsSection } from './NotificationsSettingsSection';
import { SystemBackupSettingsSection } from './SystemBackupSettingsSection';

export type { SettingsSection };

export function SettingsView({ initialSection = 'profile' }: { initialSection?: SettingsSection }) {
  const [section, setSection] = useState<SettingsSection>(initialSection);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Configuración"
        subtitle="Ajusta tu nivel, tus horarios, tus modelos de IA y respaldos locales."
      />

      <SegmentedControl
        value={section}
        onChange={setSection}
        options={[
          { value: 'profile', label: 'Perfil y horario' },
          { value: 'ai', label: 'Modelos e IA' },
          { value: 'notifications', label: 'Recordatorios' },
          { value: 'system', label: 'Sistema y respaldos' },
        ]}
      />

      {section === 'profile' && <ProfileSettingsSection />}
      {section === 'ai' && <AiModelsSettingsSection />}
      {section === 'notifications' && <NotificationsSettingsSection />}
      {section === 'system' && <SystemBackupSettingsSection />}
    </div>
  );
}
