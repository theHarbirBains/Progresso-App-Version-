import { RequestBudget } from './request-budget';

describe('RequestBudget', () => {
  let now = 0;
  const clock = () => now;

  beforeEach(() => {
    now = 0;
  });

  it('allows its limit in any window, then none until the oldest is a window old', () => {
    const budget = new RequestBudget(2, 60_000, clock);
    expect(budget.take()).toBe(true);
    now = 30_000;
    expect(budget.take()).toBe(true);
    expect(budget.take()).toBe(false);

    now = 60_000;
    expect(budget.take()).toBe(true);
    expect(budget.take()).toBe(false);
  });

  it('allows none while paused, however much is left', () => {
    const budget = new RequestBudget(10, 60_000, clock);
    budget.pause(60_000);
    now = 59_999;
    expect(budget.take()).toBe(false);
    now = 60_000;
    expect(budget.take()).toBe(true);
  });

  it('never shortens a pause already longer', () => {
    const budget = new RequestBudget(10, 60_000, clock);
    budget.pause(60_000);
    budget.pause(1_000);
    now = 30_000;
    expect(budget.take()).toBe(false);
  });
});
