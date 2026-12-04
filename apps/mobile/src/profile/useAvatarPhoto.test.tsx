import { act, renderHook } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { removeAvatarFile, uploadAvatar } from '../lib/avatarUpload';
import { useProfile } from './ProfileProvider';
import { useAvatarPhoto } from './useAvatarPhoto';

jest.mock('./ProfileProvider', () => ({ useProfile: jest.fn() }));
jest.mock('../lib/avatarUpload', () => ({
  uploadAvatar: jest.fn(),
  removeAvatarFile: jest.fn(),
}));

const OLD = 'https://cdn.example.com/avatars/user-1/old.jpg';
const NEW = 'https://cdn.example.com/avatars/user-1/new.jpg';
const updateProfile = jest.fn();
const picked = { canceled: false, assets: [{ uri: 'file:///tmp/photo.jpg' }] };

function setup(avatarUrl: string | null) {
  (useProfile as jest.Mock).mockReturnValue({ profile: { avatarUrl }, updateProfile });
  return renderHook(() => useAvatarPhoto('user-1'));
}

beforeEach(() => {
  updateProfile.mockReset().mockResolvedValue({});
  (uploadAvatar as jest.Mock).mockReset().mockResolvedValue(NEW);
  (removeAvatarFile as jest.Mock).mockReset().mockResolvedValue(undefined);
  jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync).mockResolvedValue({
    granted: true,
  } as never);
  jest
    .mocked(ImagePicker.launchImageLibraryAsync)
    .mockClear()
    .mockResolvedValue(picked as never);
});

describe('useAvatarPhoto (Edit Profile)', () => {
  it('uploads a new photo, sets it, and deletes the old file only once the profile shows the new', async () => {
    const { result } = setup(OLD);
    await act(async () => {
      await result.current.choosePhoto();
    });

    expect(uploadAvatar).toHaveBeenCalledWith('user-1', 'file:///tmp/photo.jpg');
    expect(updateProfile).toHaveBeenCalledWith({ avatarUrl: NEW });
    expect(removeAvatarFile).toHaveBeenCalledWith('user-1', OLD);
    expect(updateProfile.mock.invocationCallOrder[0]).toBeLessThan(
      (removeAvatarFile as jest.Mock).mock.invocationCallOrder[0]!,
    );
  });

  it('removes the photo: the field cleared first, then its file', async () => {
    const { result } = setup(OLD);
    await act(async () => {
      await result.current.removePhoto();
    });

    expect(updateProfile).toHaveBeenCalledWith({ avatarUrl: null });
    expect(removeAvatarFile).toHaveBeenCalledWith('user-1', OLD);
  });

  it('does nothing when the picker is cancelled', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: true } as never);
    const { result } = setup(null);
    await act(async () => {
      await result.current.choosePhoto();
    });

    expect(uploadAvatar).not.toHaveBeenCalled();
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it('says why when the upload fails, keeping the photo there was', async () => {
    (uploadAvatar as jest.Mock).mockRejectedValue(new Error('Upload failed: network error'));
    const { result } = setup(OLD);
    await act(async () => {
      await result.current.choosePhoto();
    });

    expect(result.current.error).toBe('Upload failed: network error');
    expect(updateProfile).not.toHaveBeenCalled();
    expect(removeAvatarFile).not.toHaveBeenCalled();
  });

  it('says so when Photos is turned down, never opening the picker', async () => {
    jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync).mockResolvedValue({
      granted: false,
    } as never);
    const { result } = setup(null);
    await act(async () => {
      await result.current.choosePhoto();
    });

    expect(result.current.error).toMatch(/Photo library permission is required/);
    expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
  });
});
