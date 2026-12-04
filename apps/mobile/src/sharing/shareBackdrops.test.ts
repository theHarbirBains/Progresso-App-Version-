import { themeById } from '../theme/appThemes';
import {
  backdropById,
  defaultBackdrop,
  isShareBackdropId,
  SHARE_BACKDROPS,
} from './shareBackdrops';

describe('share backgrounds', () => {
  it('are six: four theme photos and two plain designs', () => {
    expect(SHARE_BACKDROPS.map((backdrop) => backdrop.name)).toEqual([
      'Golden Hour Gym',
      'Forest',
      'Alpine',
      'Coast',
      'Midnight',
      'Accent Gradient',
    ]);
    expect(SHARE_BACKDROPS.filter((backdrop) => backdrop.kind === 'design')).toHaveLength(2);
    expect(isShareBackdropId('coast')).toBe(true);
    expect(isShareBackdropId('xmas')).toBe(false);
    expect(backdropById('alpine')).toMatchObject({
      kind: 'photo',
      photo: themeById('alpine').photo,
    });
  });

  it("start on the theme's own photo where it's one of them, else Golden Hour Gym", () => {
    expect(defaultBackdrop(themeById('coast'))).toBe('coast');
    expect(defaultBackdrop(themeById('golden-hour-gym'))).toBe('golden-hour');
    // Winter's photo isn't one of the six.
    expect(defaultBackdrop(themeById('winter'))).toBe('golden-hour');
  });
});
