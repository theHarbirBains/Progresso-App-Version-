/** A class-transformer Transform: a string arrives trimmed; anything else as it was. */
export const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
