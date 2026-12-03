import { useEffect, useMemo, useState } from 'react';
import type { RepRange } from './progression';
import { rangeForBook, type RangeBook, type RangeFor } from './topSetRule';

interface UserRangeRow {
  id: string;
  rep_range_min: number | null;
  rep_range_max: number | null;
}

interface ExceptionRow {
  user_id: string;
  exercise_id: string;
  rep_range_min: number | null;
  rep_range_max: number | null;
}

const rangeOf = (min: number | null, max: number | null): RepRange | null =>
  min !== null && max !== null ? { min, max } : null;

/**
 * Each person's ranges, read as their rows allow (your own; a client's, for their trainer). A
 * person whose ranges can't be read is left out, so their top sets stay the heaviest -- never
 * judged in a range that isn't theirs.
 */
export async function fetchRangeBooks(userIds: string[]): Promise<Map<string, RangeBook>> {
  const ids = [...new Set(userIds)];
  const books = new Map<string, RangeBook>();
  if (ids.length === 0) return books;
  // The client is the app's own (loaded as it starts); read here, not as this file loads, so the
  // pages using these ranges never need it until they ask -- a read that can't be made just
  // leaves every top set the heaviest.
  const { supabase } = await import('../lib/supabase');
  const [users, exceptions] = await Promise.all([
    supabase.from('users').select('id, rep_range_min, rep_range_max').in('id', ids),
    supabase
      .from('exercise_progression_settings')
      .select('user_id, exercise_id, rep_range_min, rep_range_max')
      .in('user_id', ids),
  ]);
  if (users.error) return books;
  for (const row of (users.data ?? []) as UserRangeRow[]) {
    books.set(row.id, {
      personal: rangeOf(row.rep_range_min, row.rep_range_max),
      exceptions: new Map(),
    });
  }
  if (!exceptions.error) {
    for (const row of (exceptions.data ?? []) as ExceptionRow[]) {
      const range = rangeOf(row.rep_range_min, row.rep_range_max);
      const book = books.get(row.user_id);
      if (range && book) book.exceptions.set(row.exercise_id, range);
    }
  }
  return books;
}

/**
 * The ranges a person's top sets are judged in, for a page showing them: read as the page opens
 * (again when the person changes). Until they're in, and where they can't be read, every top set
 * is the heaviest.
 */
export function useRangeFor(ownerId: string | null | undefined): RangeFor {
  const [book, setBook] = useState<RangeBook | null>(null);
  useEffect(() => {
    if (!ownerId) {
      setBook(null);
      return undefined;
    }
    let live = true;
    fetchRangeBooks([ownerId])
      .then((books) => {
        if (live) setBook(books.get(ownerId) ?? null);
      })
      .catch(() => {
        if (live) setBook(null);
      });
    return () => {
      live = false;
    };
  }, [ownerId]);
  return useMemo(() => rangeForBook(book), [book]);
}
