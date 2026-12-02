import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { ProgressHeader } from './ProgressHeader';

describe('ProgressHeader', () => {
  it('renders the eyebrow, heading, and supporting text', () => {
    render(
      <ProgressHeader
        onOpenAchievements={jest.fn()}
        accentColor="#2F80FF"
        modeToggle={<Text>toggle</Text>}
      />,
    );

    expect(screen.getByText('PROGRESS')).toBeTruthy();
    expect(screen.getByText('Track Your Growth')).toBeTruthy();
    expect(screen.getByTestId('progress-header-subtitle')).toHaveTextContent(
      /Consistency today\..*A stronger tomorrow\./s,
    );
  });

  it('opens Achievements from its award -- there is no menu any more', () => {
    const onOpenAchievements = jest.fn();
    render(
      <ProgressHeader
        onOpenAchievements={onOpenAchievements}
        accentColor="#2F80FF"
        modeToggle={<Text>toggle</Text>}
      />,
    );

    expect(screen.queryByTestId('progress-open-menu')).toBeNull();
    fireEvent.press(screen.getByTestId('progress-open-achievements'));

    expect(onOpenAchievements).toHaveBeenCalled();
  });

  it('renders the given modeToggle between the chrome row and the heading', () => {
    render(
      <ProgressHeader
        onOpenAchievements={jest.fn()}
        accentColor="#2F80FF"
        modeToggle={<Text testID="fake-toggle">toggle</Text>}
      />,
    );

    expect(screen.getByTestId('fake-toggle')).toBeTruthy();
  });

  it('shows a centered "Progress" title on the chrome row', () => {
    render(
      <ProgressHeader
        onOpenAchievements={jest.fn()}
        accentColor="#2F80FF"
        modeToggle={<Text>toggle</Text>}
      />,
    );

    expect(screen.getByText('Progress')).toBeTruthy();
  });

  it('hides the eyebrow/heading/supporting text when showHeading is false, but keeps the title and toggle', () => {
    render(
      <ProgressHeader
        onOpenAchievements={jest.fn()}
        accentColor="#2F80FF"
        modeToggle={<Text testID="fake-toggle">toggle</Text>}
        showHeading={false}
      />,
    );

    expect(screen.getByText('Progress')).toBeTruthy();
    expect(screen.getByTestId('fake-toggle')).toBeTruthy();
    expect(screen.queryByText('PROGRESS')).toBeNull();
    expect(screen.queryByText('Track Your Growth')).toBeNull();
    expect(screen.queryByTestId('progress-header-subtitle')).toBeNull();
  });
});
