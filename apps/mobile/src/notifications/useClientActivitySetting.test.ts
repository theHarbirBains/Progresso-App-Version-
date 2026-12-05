import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useClientActivitySetting } from './useClientActivitySetting';

const mockUpdateProfile = jest.fn();
jest.mock('../profile/ProfileProvider', () => ({
  useProfile: () => ({ updateProfile: mockUpdateProfile }),
}));

const mockMaybeSingle = jest.fn();
jest.mock('../lib/supabase', () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mockMaybeSingle }) }) }),
  },
}));

beforeEach(() => {
  mockUpdateProfile.mockReset().mockResolvedValue(undefined);
  mockMaybeSingle.mockReset();
});

describe('useClientActivitySetting', () => {
  it("reads a trainer's switch, and changes it through the profile", async () => {
    mockMaybeSingle.mockResolvedValue({ data: { notify_clients: true }, error: null });
    const { result } = renderHook(() => useClientActivitySetting('trainer-1', true));
    await waitFor(() => expect(result.current.value).toBe(true));

    await act(async () => {
      await result.current.change(false);
    });
    expect(mockUpdateProfile).toHaveBeenCalledWith({ notifyClients: false });
    expect(result.current.value).toBe(false);
  });

  it("puts it back when the change doesn't save", async () => {
    mockMaybeSingle.mockResolvedValue({ data: { notify_clients: true }, error: null });
    mockUpdateProfile.mockRejectedValue(new Error('down'));
    const { result } = renderHook(() => useClientActivitySetting('trainer-1', true));
    await waitFor(() => expect(result.current.value).toBe(true));
    await act(async () => {
      await result.current.change(false);
    });
    expect(result.current.value).toBe(true);
  });

  it('leaves the row out where the account has no such switch yet, or for someone who is not a trainer', async () => {
    mockMaybeSingle.mockResolvedValue({ data: null, error: { message: 'no column' } });
    const missing = renderHook(() => useClientActivitySetting('trainer-1', true));
    await waitFor(() => expect(mockMaybeSingle).toHaveBeenCalled());
    expect(missing.result.current.value).toBeNull();

    mockMaybeSingle.mockClear();
    const notTrainer = renderHook(() => useClientActivitySetting('user-1', false));
    expect(notTrainer.result.current.value).toBeNull();
    expect(mockMaybeSingle).not.toHaveBeenCalled();
  });
});
