import { useState, useEffect, useCallback } from 'react';

export function useAutostart() {
  const [isAutostartEnabled, setIsAutostartEnabled] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isAvailable, setIsAvailable] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checkStatus = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const { isEnabled } = await import('@tauri-apps/plugin-autostart');
      const enabled = await isEnabled();
      setIsAutostartEnabled(enabled);
      setIsAvailable(true);
    } catch {
      setIsAvailable(false);
      setIsAutostartEnabled(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkStatus();
  }, [checkStatus]);

  const toggleAutostart = useCallback(async (targetState?: boolean) => {
    try {
      setIsLoading(true);
      setError(null);
      const { enable, disable, isEnabled } = await import('@tauri-apps/plugin-autostart');
      const shouldEnable = targetState !== undefined ? targetState : !(await isEnabled());

      if (shouldEnable) {
        await enable();
      } else {
        await disable();
      }

      const updated = await isEnabled();
      setIsAutostartEnabled(updated);
      return updated;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      try {
        const { isEnabled } = await import('@tauri-apps/plugin-autostart');
        setIsAutostartEnabled(await isEnabled());
      } catch {
        // ignore
      }
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    isAutostartEnabled,
    isLoading,
    isAvailable,
    error,
    toggleAutostart,
    refresh: checkStatus,
  };
}
