/** A numeric column as Postgres returns it (a string for numeric types) as a number, or null. */
export function numberOrNull(value: string | number | null): number | null {
  return value === null ? null : Number(value);
}
