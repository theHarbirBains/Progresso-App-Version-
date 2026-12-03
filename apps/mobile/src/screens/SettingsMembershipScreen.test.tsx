import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { useMembership } from '../membership/useMembership';
import { useProfile } from '../profile/ProfileProvider';
import { SettingsMembershipScreen } from './SettingsMembershipScreen';

jest.mock('../profile/ProfileProvider', () => ({ useProfile: jest.fn() }));
jest.mock('../membership/useMembership', () => ({ useMembership: jest.fn() }));

const mockUpdateProfile = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = { goBack: jest.fn(), navigate: jest.fn() };

function renderScreen() {
  render(<SettingsMembershipScreen navigation={navigation} route={{} as never} />);
}

beforeEach(() => {
  mockUpdateProfile.mockReset();
  (useProfile as jest.Mock).mockReturnValue({ updateProfile: mockUpdateProfile });
  (useMembership as jest.Mock).mockReturnValue({
    tier: 'workouts',
    nutrition: false,
    trainerMode: false,
  });
  (Haptics.notificationAsync as jest.Mock).mockClear();
});

describe('SettingsMembershipScreen', () => {
  it('saves the membership chosen, and a success tick lands with it', async () => {
    mockUpdateProfile.mockResolvedValue(undefined);
    renderScreen();

    await act(async () => {
      fireEvent.press(screen.getByTestId('settings-membership-everything'));
    });

    expect(mockUpdateProfile).toHaveBeenCalledWith({ membershipTier: 'everything' });
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('settings-membership-error')).toBeNull();
  });

  it('says so when the change fails, with no tick', async () => {
    mockUpdateProfile.mockRejectedValue(new Error('No connection'));
    renderScreen();

    await act(async () => {
      fireEvent.press(screen.getByTestId('settings-membership-everything'));
    });

    expect(screen.getByTestId('settings-membership-error')).toHaveTextContent('No connection');
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it('does nothing for the membership already chosen', async () => {
    renderScreen();

    await act(async () => {
      fireEvent.press(screen.getByTestId('settings-membership-workouts'));
    });

    expect(mockUpdateProfile).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });
});
