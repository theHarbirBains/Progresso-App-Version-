import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { FlatList } from 'react-native';
import { WheelPicker } from './WheelPicker';

describe('WheelPicker', () => {
  it('renders every value', () => {
    render(
      <WheelPicker
        testID="wheel"
        values={['a', 'b', 'c']}
        selectedValue="a"
        onChange={jest.fn()}
      />,
    );

    expect(screen.getByTestId('wheel-item-a')).toBeTruthy();
    expect(screen.getByTestId('wheel-item-b')).toBeTruthy();
    expect(screen.getByTestId('wheel-item-c')).toBeTruthy();
  });

  it('calls onChange when an item is tapped directly', () => {
    const onChange = jest.fn();
    render(
      <WheelPicker testID="wheel" values={['a', 'b', 'c']} selectedValue="a" onChange={onChange} />,
    );

    fireEvent.press(screen.getByTestId('wheel-item-c'));

    expect(onChange).toHaveBeenCalledWith('c');
  });

  it('does not call onChange when the already-selected item is tapped again', () => {
    const onChange = jest.fn();
    render(
      <WheelPicker testID="wheel" values={['a', 'b', 'c']} selectedValue="a" onChange={onChange} />,
    );

    fireEvent.press(screen.getByTestId('wheel-item-a'));

    expect(onChange).not.toHaveBeenCalled();
  });

  it('updates onMomentumScrollEnd based on the nearest snapped item', () => {
    const onChange = jest.fn();
    render(
      <WheelPicker testID="wheel" values={['a', 'b', 'c']} selectedValue="a" onChange={onChange} />,
    );

    fireEvent(screen.UNSAFE_getByType(FlatList), 'onMomentumScrollEnd', {
      nativeEvent: { contentOffset: { y: 88 } },
    });

    expect(onChange).toHaveBeenCalledWith('c');
  });

  it('ticks once for every value it turns past, never twice for one', () => {
    render(
      <WheelPicker
        testID="wheel"
        values={['a', 'b', 'c', 'd']}
        selectedValue="a"
        onChange={jest.fn()}
      />,
    );
    (Haptics.selectionAsync as jest.Mock).mockClear();
    const list = screen.UNSAFE_getByType(FlatList);
    const scrollTo = (y: number) =>
      fireEvent(list, 'scroll', { nativeEvent: { contentOffset: { x: 0, y } } });

    scrollTo(10); // still on a
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    scrollTo(44); // b
    scrollTo(50); // still b
    scrollTo(132); // d
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(2);
  });

  it('ticks for a value tapped, not for the one already chosen', () => {
    const onChange = jest.fn();
    render(
      <WheelPicker testID="wheel" values={['a', 'b']} selectedValue="a" onChange={onChange} />,
    );
    (Haptics.selectionAsync as jest.Mock).mockClear();
    fireEvent.press(screen.getByTestId('wheel-item-a'));
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('wheel-item-b'));
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('b');
  });
});
