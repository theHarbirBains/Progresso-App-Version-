import { fireEvent, render, screen } from '@testing-library/react-native';
import { PageSheet } from './PageSheet';
import { Text } from './Text';

describe('PageSheet', () => {
  it('shows its title over what it holds, and closes from its X', () => {
    const onClose = jest.fn();
    render(
      <PageSheet visible title="Comments" onClose={onClose} testID="sheet">
        <Text>Inside</Text>
      </PageSheet>,
    );

    expect(screen.getByText('Comments')).toBeTruthy();
    expect(screen.getByText('Inside')).toBeTruthy();
    fireEvent.press(screen.getByTestId('sheet-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows nothing while closed', () => {
    render(
      <PageSheet visible={false} title="Comments" onClose={jest.fn()} testID="sheet">
        <Text>Inside</Text>
      </PageSheet>,
    );

    expect(screen.queryByTestId('sheet')).toBeNull();
  });
});
