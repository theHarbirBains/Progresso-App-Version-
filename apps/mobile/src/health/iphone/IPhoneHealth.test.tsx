import { fireEvent, render, screen } from '@testing-library/react-native';
import { IPhoneHealth } from './IPhoneHealth';
import { IPHONE_DAYS, type IPhoneHealthRead } from './iphoneHealthRead';
import type { IPhoneHealth as IPhoneHealthState } from './useIPhoneHealth';

const ACCENT = '#D99A50';
const NOW = new Date(2026, 11, 4, 14, 0);

function series(fill: (daysAgo: number) => number | null): (number | null)[] {
  return Array.from({ length: IPHONE_DAYS }, (_, i) => fill(IPHONE_DAYS - 1 - i));
}

const READ: IPhoneHealthRead = {
  days: {
    steps: series((d) => (d === 0 ? 8640 : 8000)),
    distanceKm: series(() => 6.1),
    flights: series(() => 9),
    walkingSpeedKmh: series((d) => (d === 0 ? null : 4.8)),
    asymmetryPct: series(() => 2.1),
    doubleSupportPct: series(() => 27.4),
  },
  hours: { steps: [0, 2000, 6640], distanceKm: [0, 1, 5.1], flights: [0, 4, 5] },
  steadiness: { pct: 92, at: new Date(2026, 11, 1, 9) },
};

function state(overrides: Partial<IPhoneHealthState> = {}): IPhoneHealthState {
  return {
    access: 'asked',
    read: READ,
    readAt: NOW,
    loading: false,
    connecting: false,
    error: null,
    connect: jest.fn().mockResolvedValue(undefined),
    retry: jest.fn(),
    ...overrides,
  };
}

describe('iPhone-only Health', () => {
  it('shows what the iPhone measured: steps as the hero, activity and how they walk', () => {
    render(<IPhoneHealth accent={ACCENT} health={state()} />);

    expect(screen.getByTestId('iphone-health-steps-value')).toHaveTextContent('8,640');
    expect(screen.getByTestId('iphone-health-steps-ring')).toHaveTextContent('108%');
    // Two months of steps: today against your typical day (Phase 6's usual).
    expect(screen.getByText('108% of your typical day')).toBeTruthy();
    expect(screen.getByTestId('iphone-health-steps-note')).toHaveTextContent(
      /640 more than your typical day/,
    );
    // Each measure a square widget -- no columns.
    expect(screen.getByTestId('iphone-health-distance')).toHaveTextContent(/6\.1.*km/);
    expect(screen.getByTestId('iphone-health-flights')).toHaveTextContent(/9.*flights/);
    expect(screen.getByTestId('iphone-health-steadiness')).toHaveTextContent(/92.*%/);
    expect(screen.queryByTestId('iphone-health-steps-chart')).toBeNull();
    // Apple's levels aren't guessed: its own percentage, and when it was worked out.
    expect(screen.queryByText('OK')).toBeNull();
    // Walking speed not measured today: a dash and why, never 0.
    expect(screen.getByTestId('iphone-health-walkingSpeed-value')).toHaveTextContent('—');
    expect(screen.getByTestId('iphone-health-walkingSpeed-note')).toHaveTextContent(
      /Not measured yet today/,
    );
    expect(screen.getByText(/never stored/)).toBeTruthy();
  });

  it('switches to the last 7 days', () => {
    render(<IPhoneHealth accent={ACCENT} health={state()} />);

    fireEvent.press(screen.getByLabelText('Week'));
    expect(screen.getByTestId('iphone-health-period-caption')).toHaveTextContent(
      'Last 7 days · daily average',
    );
    expect(screen.getByTestId('iphone-health-walkingSpeed')).toHaveTextContent(/4\.8.*km\/h/);
  });

  it('offers to connect Apple Health before it’s been asked -- one card, not empty tiles', () => {
    const health = state({ access: 'notAsked', read: null });
    render(<IPhoneHealth accent={ACCENT} health={health} />);

    expect(screen.getByTestId('iphone-health-nothing')).toHaveTextContent(
      /already counts your steps/,
    );
    expect(screen.queryByTestId('iphone-health-steps')).toBeNull();
    fireEvent.press(screen.getByTestId('iphone-health-connect'));
    expect(health.connect).toHaveBeenCalled();
  });

  it('says where to look when Apple Health gave nothing back', () => {
    const empty: IPhoneHealthRead = {
      ...READ,
      days: {
        steps: series(() => null),
        distanceKm: series(() => null),
        flights: series(() => null),
        walkingSpeedKmh: series(() => null),
        asymmetryPct: series(() => null),
        doubleSupportPct: series(() => null),
      },
      steadiness: null,
    };
    render(<IPhoneHealth accent={ACCENT} health={state({ read: empty })} />);

    expect(screen.getByTestId('iphone-health-nothing')).toHaveTextContent(/Health app/);
    expect(screen.queryByTestId('iphone-health-connect')).toBeNull();
  });

  it('says so where Apple Health isn’t available', () => {
    render(<IPhoneHealth accent={ACCENT} health={state({ access: 'unavailable', read: null })} />);
    expect(screen.getByTestId('iphone-health-nothing')).toHaveTextContent(/isn’t available here/);
  });

  it('shows a failed read, with Try Again', () => {
    const health = state({ error: 'Apple Health couldn’t be read', read: null });
    render(<IPhoneHealth accent={ACCENT} health={health} />);

    expect(screen.getByTestId('iphone-health-error')).toHaveTextContent(/couldn’t be read/);
    fireEvent.press(screen.getByText('Try Again'));
    expect(health.retry).toHaveBeenCalled();
  });

  it('keeps a watch a tap away', () => {
    const onAddDevice = jest.fn();
    render(<IPhoneHealth accent={ACCENT} health={state()} onAddDevice={onAddDevice} />);
    fireEvent.press(screen.getByTestId('iphone-health-add-device'));
    expect(onAddDevice).toHaveBeenCalled();
  });
});
