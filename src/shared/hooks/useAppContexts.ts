import { useContext } from 'react';
import { DatabaseContext } from '@/app/providers/DatabaseProvider';
import { ProfileContext } from '@/app/providers/ProfileProvider';
import { AudioContext } from '@/app/providers/AudioProvider';
import { AiContext } from '@/app/providers/AiProvider';

export function useDatabase() {
  const ctx = useContext(DatabaseContext);
  if (!ctx) throw new Error('useDatabase must be used inside DatabaseProvider');
  return ctx;
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used inside ProfileProvider');
  return ctx;
}

export function useAudio() {
  const ctx = useContext(AudioContext);
  if (!ctx) throw new Error('useAudio must be used inside AudioProvider');
  return ctx;
}

export function useAiGateway() {
  const ctx = useContext(AiContext);
  if (!ctx) throw new Error('useAiGateway must be used inside AiProvider');
  return ctx;
}
