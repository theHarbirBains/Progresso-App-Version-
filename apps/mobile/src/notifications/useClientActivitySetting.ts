import { useCallback, useEffect, useState } from 'react';
import { useProfile } from '../profile/ProfileProvider';
import { supabase } from '../lib/supabase';

/**
 * A trainer's Client Activity pushes (users.notify_clients -- a client's workout finished, a
 * request accepted, tracked history claimed): read for itself, so a database without the switch
 * yet leaves the profile alone and the row out (null); changed through the profile, as the other
 * notification switches are, and put back if it doesn't save.
 */
export function useClientActivitySetting(userId: string | undefined, trainer: boolean) {
  const { updateProfile } = useProfile();
  const [value, setValue] = useState<boolean | null>(null);

  useEffect(() => {
    if (!userId || !trainer) return undefined;
    let cancelled = false;
    void (async () => {
      try {
        const { data, error } = await supabase
          .from('users')
          .select('notify_clients')
          .eq('id', userId)
          .maybeSingle();
        if (cancelled || error || !data) return;
        setValue((data as { notify_clients: boolean | null }).notify_clients !== false);
      } catch {
        // Not there yet: no row.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, trainer]);

  const change = useCallback(
    async (next: boolean) => {
      const previous = value;
      setValue(next);
      try {
        await updateProfile({ notifyClients: next });
      } catch {
        setValue(previous);
      }
    },
    [value, updateProfile],
  );

  return { value, change };
}
