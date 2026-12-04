import { fireEvent, render, screen } from '@testing-library/react-native';
import { Avatar, IMAGE_FADE_MS, nameInitial } from './Avatar';
import { colors } from './theme';

const baseProps = {
  initial: null,
  size: 72,
  iconSize: 32,
  iconColor: '#29E3C7',
  testID: 'avatar',
};

describe('nameInitial', () => {
  it("is a name's first letter, upper-cased -- a username's own, never its @", () => {
    expect(nameInitial('Sam Lee')).toBe('S');
    expect(nameInitial('@sam')).toBe('S');
    expect(nameInitial('  émile')).toBe('É');
    expect(nameInitial('')).toBeNull();
    expect(nameInitial('@')).toBeNull();
    expect(nameInitial(null)).toBeNull();
  });
});

describe('Avatar', () => {
  it('renders the picture when a uri is given', () => {
    render(<Avatar {...baseProps} uri="https://example.test/a.jpg" />);

    const image = screen.getByTestId('avatar');
    expect(image.props.source).toEqual({ uri: 'https://example.test/a.jpg' });
    expect(image.props.style).toEqual({
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: colors.surfaceRaised,
    });
    // It fades in over that surface rather than popping in.
    expect(image.props.transition).toBe(IMAGE_FADE_MS);
  });

  it('shows the initial letter when there is no picture', () => {
    render(<Avatar {...baseProps} uri={null} initial="H" />);

    expect(screen.getByTestId('avatar')).toHaveTextContent('H');
  });

  it('with `circle`, holds the initial in a circle the size of the picture, so rows line up', () => {
    render(<Avatar {...baseProps} size={44} uri={null} initial="H" circle />);

    const circle = screen.getByTestId('avatar');
    expect(circle).toHaveTextContent('H');
    expect(circle).toHaveStyle({
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.surfaceRaised,
    });
    expect(circle.props.accessibilityLabel).toBe('Profile picture');
  });

  it('with `circle`, the person icon sits in the circle too, and a photo is still just the photo', () => {
    const { rerender } = render(<Avatar {...baseProps} uri={null} circle />);
    expect(screen.getByTestId('avatar')).toHaveStyle({ width: 72, height: 72 });

    rerender(<Avatar {...baseProps} uri="https://example.test/a.jpg" circle />);
    expect(screen.getByTestId('avatar').props.source).toEqual({
      uri: 'https://example.test/a.jpg',
    });
  });

  it('shows the person icon (not an initial or an image) when there is no picture and no initial', () => {
    render(<Avatar {...baseProps} uri={null} initial={null} />);

    const icon = screen.getByTestId('avatar');
    expect(icon.props.source).toBeUndefined();
    expect(screen.queryByText(/[a-zA-Z]/)).toBeNull();
  });

  it('falls back to the initial/icon when the image fails to load (missing/deleted file)', () => {
    render(<Avatar {...baseProps} uri="https://example.test/gone.jpg" initial="H" />);

    fireEvent(screen.getByTestId('avatar'), 'error');

    expect(screen.getByTestId('avatar')).toHaveTextContent('H');
  });

  it('resets the failed state when the uri changes (e.g. after uploading a new picture)', () => {
    const { rerender } = render(
      <Avatar {...baseProps} uri="https://example.test/old.jpg" initial="H" />,
    );

    fireEvent(screen.getByTestId('avatar'), 'error');
    expect(screen.getByTestId('avatar')).toHaveTextContent('H');

    rerender(<Avatar {...baseProps} uri="https://example.test/new.jpg" initial="H" />);

    expect(screen.getByTestId('avatar').props.source).toEqual({
      uri: 'https://example.test/new.jpg',
    });
  });
});
