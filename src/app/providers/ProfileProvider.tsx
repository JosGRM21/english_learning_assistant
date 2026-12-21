import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { LearnerProfile } from '@/core/types/profile';
import { DatabaseContext } from './DatabaseProvider';

export interface ProfileContextValue {
  profile: LearnerProfile | null;
  isMinimumViableDay: boolean;
  setMinimumViableDay: (value: boolean) => void;
  updateProfile: (patch: Partial<Omit<LearnerProfile, 'id' | 'updatedAt'>>) => Promise<LearnerProfile | null>;
  refreshProfile: () => Promise<void>;
  isLoading: boolean;
}

export const ProfileContext = createContext<ProfileContextValue | null>(null);

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const dbCtx = useContext(DatabaseContext);
  const [profile, setProfile] = useState<LearnerProfile | null>(null);
  const [isMinimumViableDay, setMinimumViableDay] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    if (!dbCtx?.isReady || !dbCtx.profileRepo) return;
    setIsLoading(true);
    try {
      const loaded = await dbCtx.profileRepo.getProfile();
      setProfile(loaded);
    } finally {
      setIsLoading(false);
    }
  }, [dbCtx]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const updateProfile = useCallback(
    async (patch: Partial<Omit<LearnerProfile, 'id' | 'updatedAt'>>) => {
      if (!dbCtx?.profileRepo) return null;
      const updated = await dbCtx.profileRepo.updateProfile(patch);
      setProfile(updated);
      return updated;
    },
    [dbCtx],
  );

  const value = useMemo<ProfileContextValue>(
    () => ({
      profile,
      isMinimumViableDay,
      setMinimumViableDay,
      updateProfile,
      refreshProfile,
      isLoading,
    }),
    [profile, isMinimumViableDay, updateProfile, refreshProfile, isLoading],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}
