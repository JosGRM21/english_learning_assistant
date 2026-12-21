import React from 'react';
import { DatabaseProvider } from './DatabaseProvider';
import { ProfileProvider } from './ProfileProvider';
import { AudioProvider } from './AudioProvider';
import { AiProvider } from './AiProvider';

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <DatabaseProvider>
      <ProfileProvider>
        <AudioProvider>
          <AiProvider>{children}</AiProvider>
        </AudioProvider>
      </ProfileProvider>
    </DatabaseProvider>
  );
}
