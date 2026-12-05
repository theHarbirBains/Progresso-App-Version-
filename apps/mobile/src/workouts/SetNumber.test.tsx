import { ActionSheetIOS } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SetNumber } from './SetNumber';

afterEach(() => jest.restoreAllMocks());

describe('SetNumber -- held', () => {
  it("offers the set's own actions: warm-up or working set, and Remove as a swipe does", () => {
    const sheet = jest
      .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
      .mockImplementation(() => {});
    const onToggleWarmup = jest.fn();
    const onRemove = jest.fn();
    const { rerender } = render(
      <SetNumber
        index={2}
        onToggleWarmup={onToggleWarmup}
        onRemove={onRemove}
        accentColor="#D99A50"
        testID="set"
      />,
    );

    fireEvent(screen.getByTestId('set-number'), 'longPress');
    expect(sheet.mock.calls[0][0]).toMatchObject({
      title: 'Set 2',
      options: ['Mark as Warm-up', 'Remove Set', 'Cancel'],
      destructiveButtonIndex: [1],
    });
    sheet.mock.calls[0][1](0);
    expect(onToggleWarmup).toHaveBeenCalledTimes(1);
    sheet.mock.calls[0][1](1);
    expect(onRemove).toHaveBeenCalledTimes(1);

    rerender(
      <SetNumber
        index={2}
        warmup
        onToggleWarmup={onToggleWarmup}
        onRemove={onRemove}
        accentColor="#D99A50"
        testID="set"
      />,
    );
    fireEvent(screen.getByTestId('set-number'), 'longPress');
    expect(sheet.mock.calls[1][0].options).toEqual(['Make Working Set', 'Remove Set', 'Cancel']);
  });

  it('offers a drop its Remove', () => {
    const sheet = jest
      .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
      .mockImplementation(() => {});
    const onRemove = jest.fn();
    render(<SetNumber index={2} drop onRemove={onRemove} accentColor="#D99A50" testID="set" />);

    fireEvent(screen.getByTestId('set-drop'), 'longPress');
    expect(sheet.mock.calls[0][0].options).toEqual(['Remove Drop', 'Cancel']);
    sheet.mock.calls[0][1](0);
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});
