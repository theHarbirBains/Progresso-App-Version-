import type { Standing } from './baselines';
import type { MetricReading } from './healthSummary';
import { RECOVERY_NOTE, recoveryLine } from './recovery';
import type { MetricKey } from '../preview/healthCatalog';

jest.mock('../../lib/supabase', () => ({ supabase: {} }));

function reading(key: MetricKey, standing: Standing | null, asOf: string | null = null) {
  return { key, standing, asOf } as MetricReading;
}

describe('recovery, in one line', () => {
  it('names the signals outside their usual -- never a score', () => {
    expect(recoveryLine([reading('hrv', 'within'), reading('restingHr', 'above')])).toEqual({
      line: 'Resting heart rate above your usual',
      note: null,
    });
    expect(
      recoveryLine([
        reading('hrv', 'below'),
        reading('restingHr', 'within'),
        reading('sleep', 'below'),
        reading('temperature', 'above'),
      ])?.line,
    ).toBe('HRV below, sleep below and wrist temperature above your usual');
  });

  it('says when they’re all within their usual', () => {
    expect(recoveryLine([reading('hrv', 'within'), reading('sleep', 'within')])?.line).toBe(
      'All within your usual',
    );
    expect(recoveryLine([reading('sleep', 'within')])?.line).toBe('Sleep within your usual');
  });

  it('adds the one fixed line only when HRV is below and resting heart rate above', () => {
    const together = recoveryLine([reading('hrv', 'below'), reading('restingHr', 'above')]);
    expect(together).toEqual({
      line: 'HRV below and resting heart rate above your usual',
      note: RECOVERY_NOTE,
    });
    expect(RECOVERY_NOTE).not.toMatch(/should|rest today|recovered|doctor/i);
    expect(
      recoveryLine([reading('hrv', 'below'), reading('restingHr', 'within')])?.note,
    ).toBeNull();
    expect(recoveryLine([reading('hrv', 'above'), reading('restingHr', 'above')])?.note).toBeNull();
  });

  it('leaves out a signal from an earlier day, or one still without a usual', () => {
    expect(
      recoveryLine([reading('hrv', 'below', 'Yesterday'), reading('restingHr', 'within')])?.line,
    ).toBe('Resting heart rate within your usual');
    expect(recoveryLine([reading('hrv', null), reading('sleep', null)])).toBeNull();
  });
});
