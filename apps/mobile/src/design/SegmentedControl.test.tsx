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
        fireEvent(screen.getByTestId('unit'), 'layout', {
          nativeEvent: { layout: { x: 0, y: 0, width: 128, height: 44 } },
        });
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

    it("draws the chosen label's ink on the thumb itself, a copy VoiceOver never hears", () => {
      render(
        <SegmentedControl
          testID="unit"
          options={options}
          value="kg"
          onChange={jest.fn()}
          accentColor="#E8A33D"
          onAccentColor="#111111"
          sliding
        />,
      );
      layOut();
      // VoiceOver hears each label once; the copy under the thumb is in the ink that reads on it.
      expect(screen.getAllByText('KG')).toHaveLength(1);
      expect(screen.getByText('KG')).not.toHaveStyle({ color: '#111111' });
      const copies = screen.getAllByText('KG', { includeHiddenElements: true });
      expect(copies).toHaveLength(2);
      expect(copies[1]).toHaveStyle({ color: '#111111' });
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
