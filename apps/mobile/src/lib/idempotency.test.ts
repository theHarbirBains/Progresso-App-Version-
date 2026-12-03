import { alreadySaved, newIdempotencyKey } from './idempotency';

describe('idempotency keys', () => {
  it('makes a new, well-formed key each time', () => {
    const a = newIdempotencyKey();
    const b = newIdempotencyKey();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('knows a row already saved by its own id -- and nothing else', () => {
    expect(
      alreadySaved({
        code: '23505',
        message: 'duplicate key value violates unique constraint "food_logs_pkey"',
      }),
    ).toBe(true);
    // Another unique rule broken is a real error.
    expect(
      alreadySaved({
        code: '23505',
        message: 'duplicate key value violates unique constraint "sets_live_slot_key"',
      }),
    ).toBe(false);
    expect(alreadySaved({ code: '42501', message: 'permission denied' })).toBe(false);
    expect(alreadySaved(null)).toBe(false);
  });
});
