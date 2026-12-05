import { ActionSheetIOS } from 'react-native';

/**
 * Answers the next iPhone menu (design/itemMenu.ts's action sheet) by choosing `label` in it --
 * what a person tapping a set's number and then Mark as Warm-up does. Call before the tap.
 */
export function chooseInNextMenu(label: string): void {
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementationOnce((options, choose) => {
      const index = options.options.indexOf(label);
      if (index < 0) throw new Error(`"${label}" isn't in the menu: ${options.options.join(', ')}`);
      choose(index);
    });
}
