/**
 * A workout's exercises in a new order, as the order indices to save: the indices they already
 * hold, handed out again in the new order -- so no index is ever one another exercise holds (a
 * removed one keeps its own), and only the exercises that move are written. `items` in the new
 * order.
 */
export function reassignOrder<T extends { orderIndex: number }>(
  items: readonly T[],
): { item: T; orderIndex: number }[] {
  const slots = items.map((item) => item.orderIndex).sort((a, b) => a - b);
  return items
    .map((item, position) => ({ item, orderIndex: slots[position] }))
    .filter(({ item, orderIndex }) => item.orderIndex !== orderIndex);
}
