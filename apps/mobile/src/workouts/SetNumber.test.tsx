import { ActionSheetIOS } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SetNumber } from './SetNumber';

afterEach(() => jest.restoreAllMocks());

describe('SetNumber -- tapped', () => {
  it('a tap marks the set a warm-up at once -- no menu in the way -- and a tap again undoes it', () => {
    const sheet = jest
      .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
      .mockImplementation(() => {});
    const onToggleWarmup = jest.fn();
    const { rerender } = render(
      <SetNumber
        index={1}
        onToggleWarmup={onToggleWarmup}
        onRemove={jest.fn()}
        accentColor="#D99A50"
        testID="set"
      />,
    );

    const key = screen.getByTestId('set-number');
    expect(key).toHaveTextContent('1');
    expect(key.props.accessibilityHint).toBe('Marks it a warm-up');
    fireEvent.press(key);
    expect(onToggleWarmup).toHaveBeenCalledTimes(1);
    expect(sheet).not.toHaveBeenCalled();

    rerender(
      <SetNumber
        index={1}
        warmup
        onToggleWarmup={onToggleWarmup}
        onRemove={jest.fn()}
        accentColor="#D99A50"
        testID="set"
      />,
    );
    expect(screen.getByTestId('set-number')).toHaveTextContent('W');
    expect(screen.getByTestId('set-number').props.accessibilityLabel).toBe('Set 1, warm-up');
    fireEvent.press(screen.getByTestId('set-number'));
    expect(onToggleWarmup).toHaveBeenCalledTimes(2);
  });

  it('gives VoiceOver Remove Set as an action, as a swipe does', () => {
    const onRemove = jest.fn();
    render(
      <SetNumber
        index={1}
        onToggleWarmup={jest.fn()}
        onRemove={onRemove}
        accentColor="#D99A50"
        testID="set"
      />,
    );

    fireEvent(screen.getByTestId('set-number'), 'accessibilityAction', {
      nativeEvent: { actionName: 'remove' },
    });
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});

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
