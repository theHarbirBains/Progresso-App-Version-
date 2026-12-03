import {
  LEADERBOARD_BOARDS,
  LEADERBOARD_MUSCLES,
  leaderboardValue,
  muscleLabel,
} from './leaderboardBoards';

describe('leaderboardBoards', () => {
  it('offers Rank, Weight, Sets, Workouts and a Muscle, in that order', () => {
    expect(LEADERBOARD_BOARDS.map((board) => board.label)).toEqual([
      'Rank',
      'Weight',
      'Sets',
      'Workouts',
      'Muscle',
    ]);
  });

  it('ranks every muscle group but Full Body and Other', () => {
    expect(LEADERBOARD_MUSCLES).toContain('chest');
    expect(LEADERBOARD_MUSCLES).toContain('adductors');
    expect(LEADERBOARD_MUSCLES).not.toContain('full_body');
    expect(LEADERBOARD_MUSCLES).not.toContain('other');
    expect(muscleLabel('quadriceps')).toBe('Quadriceps');
  });

  it("reads each board's figure, weight in the person's unit", () => {
    expect(leaderboardValue('ap', 2250, 'lb')).toBe('2,250 AP');
    expect(leaderboardValue('volume', 21867.5, 'lb')).toBe('48,210 lb');
    expect(leaderboardValue('volume', 1000, 'kg')).toBe('1,000 kg');
    expect(leaderboardValue('sets', 1, 'kg')).toBe('1 set');
    expect(leaderboardValue('muscle', 64, 'kg')).toBe('64 sets');
    expect(leaderboardValue('workouts', 14, 'kg')).toBe('14 workouts');
    expect(leaderboardValue('workouts', 1, 'kg')).toBe('1 workout');
  });
});
