import { countText } from './countText';

describe('countText', () => {
  it('says one in the singular and anything else in the plural, the figure grouped', () => {
    expect(countText(1, 'set', 'sets')).toBe('1 set');
    expect(countText(0, 'set', 'sets')).toBe('0 sets');
    expect(countText(12, 'day logged', 'days logged')).toBe('12 days logged');
    expect(countText(1240, 'step', 'steps')).toBe('1,240 steps');
  });
});
