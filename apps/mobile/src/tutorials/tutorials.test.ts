import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { stepText, TUTORIALS, type TutorialKey } from './tutorials';

/** Every source file of the app (not tests), as text. */
function appSources(): string {
  const root = join(__dirname, '..');
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !path.includes('tutorials'))
        files.push(path);
    }
  };
  walk(root);
  return files.map((file) => readFileSync(file, 'utf8')).join('\n');
}

describe('the first-time tutorials', () => {
  const sources = appSources();
  const keys = Object.keys(TUTORIALS) as TutorialKey[];

  it('are short: a few steps each, every one a title and a line', () => {
    for (const key of keys) {
      const { steps } = TUTORIALS[key];
      expect(steps.length).toBeGreaterThanOrEqual(3);
      expect(steps.length).toBeLessThanOrEqual(6);
      for (const step of steps) {
        expect(step.title.length).toBeGreaterThan(0);
        expect(stepText(step, { nutrition: true }).length).toBeLessThanOrEqual(130);
      }
    }
  });

  it('point only at what a page marks as a target', () => {
    for (const key of keys) {
      for (const { target } of TUTORIALS[key].steps) {
        expect(sources.includes(`'${target}'`) || sources.includes(`"${target}"`)).toBe(true);
      }
    }
  });

  it('never mention food without Nutrition in the membership', () => {
    const food = /food|meal|calorie|protein|macro|nutrient|nutrition/i;
    // Nutrition's own tutorial is only on its tab, which only shows with Nutrition.
    for (const key of keys.filter((k) => k !== 'nutrition')) {
      for (const step of TUTORIALS[key].steps) {
        expect(`${step.title} ${stepText(step, { nutrition: false })}`).not.toMatch(food);
      }
    }
    // With it, Feed's quick start says food can be logged too.
    const quick = TUTORIALS.feed.steps.find((step) => step.target === 'feed.quick')!;
    expect(stepText(quick, { nutrition: true })).toMatch(/log food/);
  });
});
