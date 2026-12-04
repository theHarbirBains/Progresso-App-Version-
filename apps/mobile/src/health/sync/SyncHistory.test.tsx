import { fireEvent, render, screen } from '@testing-library/react-native';
import { SyncHistory, triggerName, whenRan } from './SyncHistory';

let mockAnswers: { data: unknown; error: { message: string } | null }[] = [];
const mockEq = jest.fn();
jest.mock('../../lib/supabase', () => ({
  supabase: {
    from: () => {
      const builder: Record<string, unknown> = {};
      builder.select = () => builder;
      builder.eq = (...args: unknown[]) => {
        mockEq(...args);
        return builder;
      };
      builder.order = () => builder;
      builder.limit = async () => mockAnswers.shift() ?? { data: [], error: null };
      return builder;
    },
  },
}));

const NOW = new Date();
const earlier = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();

beforeEach(() => {
  mockAnswers = [];
  mockEq.mockClear();
});

describe('a connection’s recent syncs', () => {
  it('lists each: when, what started it, and what it saved -- or why it failed', async () => {
    mockAnswers = [
      {
        data: [
          {
            trigger: 'webhook',
            started_at: earlier(5),
            status: 'succeeded',
            rows_upserted: 12,
            error: null,
          },
          {
            trigger: 'app_open',
            started_at: earlier(60),
            status: 'failed',
            rows_upserted: 0,
            error: 'Oura couldn’t be reached. It will try again.',
          },
        ],
        error: null,
      },
    ];
    render(<SyncHistory provider="oura" refreshKey="1" />);

    expect(await screen.findByTestId('sync-history-oura-0')).toHaveTextContent(/Oura update/);
    expect(screen.getByTestId('sync-history-oura-0')).toHaveTextContent(/12 saved/);
    expect(screen.getByTestId('sync-history-oura-1')).toHaveTextContent(/couldn’t be reached/);
    expect(mockEq).toHaveBeenCalledWith('provider', 'oura');
  });

  it('says when there are none yet', async () => {
    render(<SyncHistory provider="apple_health" refreshKey={null} />);
    expect(await screen.findByText('No syncs yet.')).toBeTruthy();
  });

  it('says when they can’t be read, with Try Again', async () => {
    mockAnswers = [
      { data: null, error: { message: 'Offline' } },
      {
        data: [
          {
            trigger: 'manual',
            started_at: earlier(1),
            status: 'succeeded',
            rows_upserted: 3,
            error: null,
          },
        ],
        error: null,
      },
    ];
    render(<SyncHistory provider="apple_health" refreshKey={null} />);
    expect(await screen.findByText('The sync history couldn’t be read.')).toBeTruthy();
    fireEvent.press(screen.getByTestId('sync-history-apple_health-retry'));
    expect(await screen.findByTestId('sync-history-apple_health-0')).toHaveTextContent(/Sync Now/);
  });

  it('names when and why plainly', () => {
    expect(whenRan(earlier(0))).toMatch(/^Today /);
    expect(triggerName('background')).toBe('In the background');
    expect(triggerName('something-new')).toBe('Sync');
  });
});
