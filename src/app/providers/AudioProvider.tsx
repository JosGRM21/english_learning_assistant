import React, { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { AudioService, getVoiceForAccent } from '@/infrastructure/audio/AudioService';
import { ProfileContext } from './ProfileProvider';

export interface AudioContextValue {
  audioService: AudioService;
  speak: (text: string, rate?: number) => Promise<void>;
  prefetch: (text: string, rate?: number) => Promise<void>;
  stop: () => void;
}

export const AudioContext = createContext<AudioContextValue | null>(null);

export function AudioProvider({ children }: { children: React.ReactNode }) {
  const profileCtx = useContext(ProfileContext);
  const audioService = useMemo(() => new AudioService(), []);

  useEffect(() => {
    return () => {
      audioService.dispose();
    };
  }, [audioService]);

  const accent = profileCtx?.profile?.accentPreference ?? 'US';

  const speak = useCallback(
    async (text: string, rate = 1.0) => {
      const voice = getVoiceForAccent(accent);
      await audioService.speak(text, rate, voice);
    },
    [audioService, accent],
  );

  const prefetch = useCallback(
    async (text: string, rate = 1.0) => {
      const voice = getVoiceForAccent(accent);
      await audioService.prefetch(text, rate, voice);
    },
    [audioService, accent],
  );

  const stop = useCallback(() => {
    audioService.stop();
  }, [audioService]);

  const value = useMemo<AudioContextValue>(
    () => ({ audioService, speak, prefetch, stop }),
    [audioService, speak, prefetch, stop],
  );

  return <AudioContext.Provider value={value}>{children}</AudioContext.Provider>;
}
