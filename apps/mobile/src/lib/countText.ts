/**
 * A count with its noun: "1 set", "12 sets", "1,240 steps" -- the figure grouped in thousands, the
 * noun singular only for exactly one.
 */
export function countText(n: number, one: string, many: string): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}
