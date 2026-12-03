import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { haptic } from './haptics';
import { SegmentedControl } from './SegmentedControl';

jest.mock('./haptics', () => ({ haptic: jest.fn() }));

const options = [
  { label: 'KG', value: 'kg' as const },
  { label: 'LB', value: 'lb' as const },
];

describe('SegmentedControl', () => {
  it('renders every option', () => {
    render(<SegmentedControl testID="unit" options={options} value="kg" onChange={jest.fn()} />);

    expect(screen.getByTestId('unit-kg')).toBeTruthy();
    expect(screen.getByTestId('unit-lb')).toBeTruthy();
  });

  it('marks the selected option via accessibilityState', () => {
    render(<SegmentedControl testID="unit" options={options} value="lb" onChange={jest.fn()} />);

    expect(screen.getByTestId('unit-lb').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('unit-kg').props.accessibilityState.selected).toBe(false);
  });

  it('calls onChange with the pressed value', () => {
    const onChange = jest.fn();
    render(<SegmentedControl testID="unit" options={options} value="kg" onChange={onChange} />);

    fireEvent.press(screen.getByTestId('unit-lb'));

    expect(onChange).toHaveBeenCalledWith('lb');
  });

  it('does not call onChange when disabled', () => {
    const onChange = jest.fn();
    render(
      <SegmentedControl testID="unit" options={options} value="kg" onChange={onChange} disabled />,
    );

    fireEvent.press(screen.getByTestId('unit-lb'));

    expect(onChange).not.toHaveBeenCalled();
  });

  describe('sliding (Meet Day)', () => {
    function layOut() {
      act(() => {
        fireEvent(screen.getByTestId('unit-kg'), 'layout', {
          nativeEvent: { layout: { x: 4, y: 4, width: 60, height: 36 } },
        });
        fireEvent(screen.getByTestId('unit-lb'), 'layout', {
          nativeEvent: { layout: { x: 64, y: 4, width: 60, height: 36 } },
        });
      });
    }

    it('shows the choice as one thumb once the segments are laid out', () => {
      render(
        <SegmentedControl
          testID="unit"
          options={options}
          value="kg"
          onChange={jest.fn()}
          accentColor="#E8A33D"
          sliding
        />,
      );
      // Until then, the chosen segment carries the colour itself.
      expect(screen.queryByTestId('unit-thumb')).toBeNull();
      layOut();
      expect(screen.getByTestId('unit-thumb')).toBeTruthy();
      expect(screen.getByTestId('unit-kg')).not.toHaveStyle({ backgroundColor: '#E8A33D' });
    });

    it('gives a selection haptic for a new choice, and none for the one already chosen', () => {
      const onChange = jest.fn();
      render(
        <SegmentedControl testID="unit" options={options} value="kg" onChange={onChange} sliding />,
      );
      fireEvent.press(screen.getByTestId('unit-kg'));
      expect(haptic).not.toHaveBeenCalled();
      fireEvent.press(screen.getByTestId('unit-lb'));
      expect(haptic).toHaveBeenCalledWith('selection');
      expect(onChange).toHaveBeenLastCalledWith('lb');
    });

    it('is the old control unless asked: no thumb, no haptic', () => {
      jest.mocked(haptic).mockClear();
      render(<SegmentedControl testID="unit" options={options} value="kg" onChange={jest.fn()} />);
      layOut();
      expect(screen.queryByTestId('unit-thumb')).toBeNull();
      fireEvent.press(screen.getByTestId('unit-lb'));
      expect(haptic).not.toHaveBeenCalled();
    });
  });
});
