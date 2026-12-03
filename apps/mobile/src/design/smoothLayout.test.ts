import { LayoutAnimation } from 'react-native';
import { FOLD_MS, foldSmoothly } from './smoothLayout';

describe('foldSmoothly', () => {
  it('springs the next layout change into place -- without a wobble -- and does nothing under Reduce Motion', () => {
    const configure = jest
      .spyOn(LayoutAnimation, 'configureNext')
      .mockImplementation(() => undefined);

    foldSmoothly(false);
    expect(configure).toHaveBeenCalledWith(
      expect.objectContaining({
        duration: FOLD_MS,
        update: { type: 'spring', springDamping: 0.9 },
      }),
    );

    configure.mockClear();
    foldSmoothly(true);
    expect(configure).not.toHaveBeenCalled();
    configure.mockRestore();
  });
});
