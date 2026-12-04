import { useCallback, useEffect, useRef, useState } from 'react';
import { searchUsers, type FollowSearchResult } from '../lib/api';
import { useDebouncedValue } from '../lib/useDebouncedValue';

/**
 * People on Progresso by name or username, as it's typed: searched once the typing pauses
 * (useDebouncedValue), only the latest answer kept -- so a slow one never lands over a newer
 * one. Nothing is searched for an empty box. Who comes back is the API's: never anyone blocked
 * either way, and only people who finished signing up.
 */
export function usePeopleSearch(accessToken: string | undefined, typed: string) {
  const query = useDebouncedValue(typed.trim());
  const [results, setResults] = useState<FollowSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const run = useCallback(async () => {
    const read = ++latest.current;
    setError(null);
    if (!query || !accessToken) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const found = await searchUsers(accessToken, query);
      if (read === latest.current) setResults(found);
    } catch (err) {
      if (read === latest.current) {
        setError(err instanceof Error ? err.message : 'Failed to search people');
      }
    } finally {
      if (read === latest.current) setLoading(false);
    }
  }, [query, accessToken]);

  useEffect(() => {
    void run();
  }, [run]);

  return {
    /** What's searched for: the typing, once it pauses. */
    query,
    results,
    /** For a page that changes a row in place (a follow sent from it). */
    setResults,
    loading,
    error,
    setError,
    retry: run,
  };
}
