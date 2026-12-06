import {
  forgetCoachedMuscles,
  readCoachedMuscles,
  rememberCoachedMuscles,
} from './coachedGroupMuscles';

describe('coachedGroupMuscles', () => {
  it("keeps a group's muscle groups as the library names them, in the split's order", async () => {
    await rememberCoachedMuscles('g1', ['quads', 'chest', 'abs']);
    expect(await readCoachedMuscles('g1')).toEqual(['chest', 'core', 'quadriceps']);
    // Another group's are its own.
    expect(await readCoachedMuscles('g2')).toEqual([]);
  });

  it('keeps nothing when none were picked, and forgets them once the group is over', async () => {
    await rememberCoachedMuscles('g3', []);
    expect(await readCoachedMuscles('g3')).toEqual([]);
    await rememberCoachedMuscles('g4', ['back']);
    await forgetCoachedMuscles('g4');
    expect(await readCoachedMuscles('g4')).toEqual([]);
  });
});
