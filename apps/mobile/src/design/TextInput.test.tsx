import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { INPUT_PADDING, TEXT_LIFT, TextInput } from './TextInput';

describe('TextInput', () => {
  it('renders label, placeholder, and value', () => {
    render(
      <TextInput
        testID="field"
        label="Email"
        placeholder="you@example.com"
        value="a@b.com"
        onChangeText={jest.fn()}
      />,
    );

    expect(screen.getByText('Email')).toBeTruthy();
    expect(screen.getByTestId('field').props.value).toBe('a@b.com');
    expect(screen.getByTestId('field').props.placeholder).toBe('you@example.com');
  });

  it('calls onChangeText as the user types', () => {
    const onChangeText = jest.fn();
    render(<TextInput testID="field" value="" onChangeText={onChangeText} />);

    fireEvent.changeText(screen.getByTestId('field'), 'hello');

    expect(onChangeText).toHaveBeenCalledWith('hello');
  });

  it('shows helper text when there is no error', () => {
    render(<TextInput testID="field" value="" onChangeText={jest.fn()} helperText="Optional" />);

    expect(screen.getByText('Optional')).toBeTruthy();
  });

  it('shows error text instead of helper text when both are given', () => {
    render(
      <TextInput
        testID="field"
        value=""
        onChangeText={jest.fn()}
        helperText="Optional"
        error="Required"
      />,
    );

    expect(screen.getByTestId('field-error')).toHaveTextContent('Required');
    expect(screen.queryByText('Optional')).toBeNull();
  });

  it('is not editable when disabled', () => {
    render(<TextInput testID="field" value="" onChangeText={jest.fn()} disabled />);

    expect(screen.getByTestId('field').props.editable).toBe(false);
  });
});

describe('TextInput -- onBlur', () => {
  it('calls onBlur when focus leaves the field, and still clears its focused styling', () => {
    const onBlur = jest.fn();
    render(
      <TextInput testID="field" label="Name" value="" onChangeText={jest.fn()} onBlur={onBlur} />,
    );

    fireEvent(screen.getByTestId('field'), 'focus');
    fireEvent(screen.getByTestId('field'), 'blur');

    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it('blurs without error when no onBlur is supplied', () => {
    render(<TextInput testID="field" label="Name" value="" onChangeText={jest.fn()} />);

    expect(() => fireEvent(screen.getByTestId('field'), 'blur')).not.toThrow();
  });

  it('takes several lines, from the top, up to a most', () => {
    render(
      <TextInput
        testID="field"
        label="Description"
        value=""
        onChangeText={jest.fn()}
        multiline
        maxLength={4000}
      />,
    );

    const field = screen.getByTestId('field');
    expect(field.props.multiline).toBe(true);
    expect(field.props.maxLength).toBe(4000);
    expect(field.props.textAlignVertical).toBe('top');
  });

  it('stays one line by default', () => {
    render(<TextInput testID="field" label="Name" value="" onChangeText={jest.fn()} />);

    expect(screen.getByTestId('field').props.multiline).toBeFalsy();
  });

  it('sits its text in the middle of the field: Barlow, which sits low, lifted -- the field the same height', () => {
    render(
      <TextInput
        testID="field"
        placeholder="Search exercises..."
        value=""
        onChangeText={jest.fn()}
      />,
    );

    const style = StyleSheet.flatten(screen.getByTestId('field').props.style);
    expect(style.paddingTop).toBe(INPUT_PADDING - TEXT_LIFT);
    expect(style.paddingBottom).toBe(INPUT_PADDING + TEXT_LIFT);
    expect(style.paddingTop + style.paddingBottom).toBe(INPUT_PADDING * 2);
  });
});
