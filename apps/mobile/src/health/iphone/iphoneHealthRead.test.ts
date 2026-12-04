import {
  getRequestStatusForAuthorization,
  isHealthDataAvailable,
  queryQuantitySamples,
  queryStatisticsCollectionForQuantity,
} from '@kingstinct/react-native-healthkit';
import { IPHONE_DAYS, iphoneHealthAccess, readIPhoneHealth } from './iphoneHealthRead';

const NOW = new Date(2026, 11, 4, 14, 0);
const TODAY = new Date(2026, 11, 4);

afterEach(() => {
  jest.mocked(isHealthDataAvailable).mockReturnValue(false);
  jest.mocked(getRequestStatusForAuthorization).mockResolvedValue(1);
  jest
    .mocked(queryStatisticsCollectionForQuantity)
    .mockReset()
    .mockResolvedValue([] as never);
  jest
    .mocked(queryQuantitySamples)
    .mockReset()
    .mockResolvedValue([] as never);
});

describe('reading what an iPhone measures', () => {
  it('says whether Apple Health is here and has been asked', async () => {
    expect(await iphoneHealthAccess()).toBe('unavailable');
    jest.mocked(isHealthDataAvailable).mockReturnValue(true);
    expect(await iphoneHealthAccess()).toBe('notAsked');
    jest.mocked(getRequestStatusForAuthorization).mockResolvedValue(2);
    expect(await iphoneHealthAccess()).toBe('asked');
  });

  it('reads each type on its own -- one that fails is left empty, never the whole page', async () => {
    jest.mocked(queryStatisticsCollectionForQuantity).mockImplementation((async (
      identifier: string,
      _statistics: unknown,
      _anchor: Date,
      interval: { day?: number; hour?: number },
    ) => {
      if (identifier === 'HKQuantityTypeIdentifierWalkingSpeed') throw new Error('No access');
      if (identifier !== 'HKQuantityTypeIdentifierStepCount') return [];
      return interval.hour
        ? [{ startDate: new Date(2026, 11, 4, 9).toISOString(), sumQuantity: { quantity: 1200 } }]
        : [{ startDate: TODAY.toISOString(), sumQuantity: { quantity: 8412 } }];
    }) as never);
    jest
      .mocked(queryQuantitySamples)
      .mockResolvedValue([{ quantity: 0.92, startDate: new Date(2026, 11, 1) }] as never);

    const read = await readIPhoneHealth(NOW);

    expect(read.days.steps).toHaveLength(IPHONE_DAYS);
    expect(read.days.steps[IPHONE_DAYS - 1]).toBe(8412);
    expect(read.days.steps[IPHONE_DAYS - 2]).toBeNull();
    expect(read.days.walkingSpeedKmh.every((v) => v === null)).toBe(true);
    // Today's hours up to now: 2 PM is the 15th.
    expect(read.hours.steps).toHaveLength(15);
    expect(read.hours.steps[9]).toBe(1200);
    expect(read.hours.steps[8]).toBe(0);
    expect(read.steadiness?.pct).toBeCloseTo(92);
  });

  it('says so when nothing at all could be read', async () => {
    jest.mocked(queryStatisticsCollectionForQuantity).mockRejectedValue(new Error('Locked'));
    jest.mocked(queryQuantitySamples).mockRejectedValue(new Error('Locked'));

    await expect(readIPhoneHealth(NOW)).rejects.toThrow('Apple Health couldn’t be read');
  });
});
