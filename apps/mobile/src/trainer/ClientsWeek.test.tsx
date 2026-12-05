import { fireEvent, render, screen } from '@testing-library/react-native';
import type { TrainerClient } from '../lib/api';
import { ClientsWeek, clientsByDay, namesLine, weekdayIndex } from './ClientsWeek';
import type { ClientTraining } from './clientTraining';

jest.mock('../design/haptics', () => ({ haptic: jest.fn() }));

const ACCENT = '#D99A50';
// A Thursday: Monday to Thursday have happened, Friday to Sunday are ahead.
const THURSDAY = new Date(2026, 11, 3, 18, 0);

function client(clientId: string, displayName: string): TrainerClient {
  return {
    clientId,
    displayName,
    status: 'active',
    source: 'managed',
    awaitingClaim: false,
  } as never;
}

function week(...days: number[]): ClientTraining {
  const marks = Array<boolean>(7).fill(false);
  days.forEach((day) => (marks[day] = true));
  return { week: marks, thisWeek: days.length, last30: days.length, lastTrainedAt: null };
}

const sam = client('c1', 'Sam Park');
const ana = client('c2', 'Ana Lima');
const lee = client('c3', 'Lee Wong');

function renderWeek(training: Map<string, ClientTraining>, onShowNotYet = jest.fn()) {
  render(
    <ClientsWeek
      testID="week"
      clients={[ana, lee, sam]}
      training={training}
      accent={ACCENT}
      onShowNotYet={onShowNotYet}
      now={THURSDAY}
    />,
  );
  return onShowNotYet;
}

describe('the Clients page week', () => {
  it("leads with who's trained and their workouts, then names who hasn't yet", () => {
    const onShowNotYet = renderWeek(
      new Map([
        ['c1', week(0, 2)],
        ['c2', week()],
        ['c3', week()],
      ]),
    );

    expect(screen.getByTestId('week-hero')).toHaveTextContent(/1\s*of 3/);
    expect(screen.getByTestId('week-count-workouts')).toHaveTextContent('2');
    expect(screen.getByTestId('week-not-yet')).toHaveTextContent(/Not yet: Ana and Lee/);

    fireEvent.press(screen.getByTestId('week-not-yet'));
    expect(onShowNotYet).toHaveBeenCalled();
  });

  it("draws the week as attempt boxes: a day's count once someone trained, today edged, never a 0", () => {
    renderWeek(
      new Map([
        ['c1', week(0, 2)],
        ['c2', week(0)],
        ['c3', week()],
      ]),
    );

    // The week starts on Sunday (trainer mode's week).
    expect(screen.getByTestId('week-day-0')).toHaveTextContent('2');
    // Monday: nobody -- an empty box, not a 0.
    expect(screen.getByTestId('week-day-1')).toHaveTextContent('');
    expect(screen.getByTestId('week-day-2')).toHaveTextContent('1');
    expect(screen.getByTestId('week-day-4')).toHaveStyle({ borderColor: ACCENT });
    expect(screen.getByTestId('week-day-3')).not.toHaveStyle({ borderColor: ACCENT });
    expect(screen.getByTestId('week-days').props.accessibilityLabel).toBe(
      'This week: Sunday, 2 trained; Monday, none; Tuesday, 1 trained; Wednesday, none; Thursday, today, none',
    );
  });

  it('says so when everyone has trained', () => {
    renderWeek(
      new Map([
        ['c1', week(1)],
        ['c2', week(2)],
        ['c3', week(3)],
      ]),
    );

    expect(screen.getByTestId('week-everyone')).toHaveTextContent('Everyone has trained this week');
    expect(screen.queryByTestId('week-not-yet')).toBeNull();
  });

  it('names no one while nobody has trained -- "0 of 3" says it', () => {
    renderWeek(new Map());

    expect(screen.getByTestId('week-hero')).toHaveTextContent(/0\s*of 3/);
    expect(screen.queryByTestId('week-count-workouts')).toBeNull();
    expect(screen.queryByTestId('week-not-yet')).toBeNull();
  });
});

describe('namesLine', () => {
  it('says first names, as a sentence, then how many more', () => {
    expect(namesLine(['Lee Wong'])).toBe('Lee');
    expect(namesLine(['Lee Wong', 'Ana Lima'])).toBe('Lee and Ana');
    expect(namesLine(['Lee', 'Ana', 'Jo'])).toBe('Lee, Ana and Jo');
    expect(namesLine(['Lee', 'Ana', 'Jo', 'Mo', 'Kai'])).toBe('Lee, Ana, Jo and 2 more');
  });

  it('keeps whole names where two share a first name', () => {
    expect(namesLine(['Sam Park', 'Sam Lee', 'Ana'])).toBe('Sam Park, Sam Lee and Ana');
  });
});

describe('the week, by day', () => {
  it('counts each client once a day, Monday first', () => {
    expect(
      clientsByDay(
        [sam, ana, client('c3', 'Lee')],
        new Map([
          ['c1', week(0, 6)],
          ['c2', week(0)],
        ]),
      ),
    ).toEqual([2, 0, 0, 0, 0, 0, 1]);
  });

  it('puts Sunday first and Saturday last', () => {
    expect(weekdayIndex(new Date(2026, 10, 29))).toBe(0); // a Sunday
    expect(weekdayIndex(new Date(2026, 10, 30))).toBe(1); // a Monday
    expect(weekdayIndex(new Date(2026, 11, 5))).toBe(6); // a Saturday
  });
});
