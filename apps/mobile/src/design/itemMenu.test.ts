import { ActionSheetIOS, Alert, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { confirmDestructive, showItemMenu } from './itemMenu';

type SheetOptions = Parameters<typeof ActionSheetIOS.showActionSheetWithOptions>[0];

let sheet: jest.SpyInstance;
beforeEach(() => {
  sheet = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => {});
  jest.mocked(Haptics.impactAsync).mockClear();
  jest.mocked(Haptics.notificationAsync).mockClear();
});
afterEach(() => jest.restoreAllMocks());

describe('showItemMenu', () => {
  it("opens iPhone's own menu in the dark: the actions, the destructive one red, Cancel apart", () => {
    showItemMenu({
      title: 'Oats',
      actions: [
        { label: 'Change Amount', onPress: jest.fn() },
        { label: 'Delete', destructive: true, onPress: jest.fn() },
      ],
    });

    const options = sheet.mock.calls[0][0] as SheetOptions;
    expect(options).toMatchObject({
      title: 'Oats',
      options: ['Change Amount', 'Delete', 'Cancel'],
      cancelButtonIndex: 2,
      destructiveButtonIndex: [1],
      userInterfaceStyle: 'dark',
    });
    // It lands with the tap iPhone's menus have.
    expect(Haptics.impactAsync).toHaveBeenCalledWith('medium');
  });

  it('runs the action chosen, and nothing on Cancel', () => {
    const change = jest.fn();
    const remove = jest.fn();
    showItemMenu({
      actions: [
        { label: 'Change Amount', onPress: change },
        { label: 'Delete', destructive: true, onPress: remove },
      ],
    });
    const choose = sheet.mock.calls[0][1] as (index: number) => void;

    choose(2);
    expect(change).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    choose(1);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('opens nothing with nothing to offer', () => {
    showItemMenu({ actions: [] });
    expect(sheet).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it('is an alert with the same choices off iPhone', () => {
    const os = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    try {
      const remove = jest.fn();
      showItemMenu({
        title: 'Set 2',
        actions: [{ label: 'Remove Set', destructive: true, onPress: remove }],
      });
      const buttons = alert.mock.calls[0][2]!;
      expect(buttons.map((button) => [button.text, button.style])).toEqual([
        ['Remove Set', 'destructive'],
        ['Cancel', 'cancel'],
      ]);
      buttons[0].onPress?.();
      expect(remove).toHaveBeenCalledTimes(1);
      expect(sheet).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    }
  });
});

describe('confirmDestructive', () => {
  it('asks first, with the warning tap, and does it only once confirmed', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const onConfirm = jest.fn();

    confirmDestructive({
      title: 'Delete this workout?',
      message: 'This cannot be undone.',
      confirmLabel: 'Delete',
      keepLabel: 'Keep it',
      onConfirm,
    });

    expect(Haptics.notificationAsync).toHaveBeenCalledWith('warning');
    const buttons = alert.mock.calls[0][2]!;
    expect(buttons.map((button) => [button.text, button.style])).toEqual([
      ['Keep it', 'cancel'],
      ['Delete', 'destructive'],
    ]);
    expect(onConfirm).not.toHaveBeenCalled();
    buttons[1].onPress?.();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
