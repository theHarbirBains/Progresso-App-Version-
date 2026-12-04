import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../../auth/AuthProvider';
import { OURA_OPEN } from './ouraAvailability';
import { ouraConnected, refreshOura, setOuraAuth, syncOura, useOura } from './ouraStore';

/**
 * Keeps the Oura store in step with the app, rendering nothing: who's signed in, what's kept, and
 * a re-read of the last two days as the app opens and comes back to the front (the server does it
 * at most every 15 minutes). Oura's webhooks do the rest on the server. Development builds only
 * for now (OURA_OPEN).
 */
export function OuraSync() {
  return OURA_OPEN ? <OuraSyncWork /> : null;
}

function OuraSyncWork() {
  const { session, user } = useAuth();
  const userId = user?.id ?? null;
  const accessToken = session?.access_token ?? null;
  const connected = ouraConnected(useOura());

  useEffect(() => {
    setOuraAuth(userId && accessToken ? { userId, accessToken } : null);
  }, [userId, accessToken]);

  useEffect(() => {
    if (userId) void refreshOura();
  }, [userId]);

  useEffect(() => {
    if (!userId || !connected) return undefined;
    void syncOura('app_open');
    const app = AppState.addEventListener('change', (next) => {
      if (next === 'active') void syncOura('app_open');
    });
    return () => app.remove();
  }, [userId, connected]);

  return null;
}
