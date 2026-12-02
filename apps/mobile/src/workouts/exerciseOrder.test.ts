import { reassignOrder } from './exerciseOrder';

describe('reassignOrder', () => {
  it('hands out the indices they hold again in the new order, writing only what moves', () => {
    const a = { id: 'a', orderIndex: 1 };
    const b = { id: 'b', orderIndex: 4 };
    const c = { id: 'c', orderIndex: 7 };
    // c moved to the top.
    expect(reassignOrder([c, a, b])).toEqual([
      { item: c, orderIndex: 1 },
      { item: a, orderIndex: 4 },
      { item: b, orderIndex: 7 },
    ]);
    // a and b swapped; c stays.
    expect(reassignOrder([b, a, c])).toEqual([
      { item: b, orderIndex: 1 },
      { item: a, orderIndex: 4 },
    ]);
    expect(reassignOrder([a, b, c])).toEqual([]);
  });
});
