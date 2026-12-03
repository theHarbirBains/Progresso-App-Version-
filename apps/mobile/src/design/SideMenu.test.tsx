import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  APP_MENU_SECTIONS,
  appMenuSectionsFor,
  TRAINER_MENU_SECTIONS,
} from '../navigation/appMenuSections';
import * as navigationTransitions from '../navigation/navigationTransitions';
import { MenuButton, SideMenu, SideMenuContext } from './SideMenu';

function renderMenu(overrides: Partial<Parameters<typeof SideMenu>[0]> = {}) {
  const props = {
    visible: true,
    sections: APP_MENU_SECTIONS,
    activeRoute: 'Achievements',
    onNavigate: jest.fn(),
    onClose: jest.fn(),
    accentColor: '#E8A33D',
    onAccentColor: '#12110F',
    ...overrides,
  };
  render(<SideMenu {...props} />);
  return props;
}

describe('SideMenu', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('is nothing at all while closed', () => {
    renderMenu({ visible: false });
    expect(screen.queryByTestId('side-menu')).toBeNull();
  });

  it('lists everything the menu held but the tabs, Settings last', () => {
    renderMenu();
    // Workouts and Progress are tabs of their own, so never here too.
    expect(screen.queryByTestId('side-menu-WorkoutHistory')).toBeNull();
    expect(screen.queryByTestId('side-menu-ProgressOverview')).toBeNull();
    const labels = [
      'Log a Past Workout',
      'Achievements',
      'Workout Splits',
      'Exercise Library',
      'Food Library',
      'Nutrition Goals',
      'Nutrition History',
      'Find People',
      'Trainer Access',
      'Settings',
    ];
    for (const label of labels) expect(screen.getByLabelText(label)).toBeTruthy();
    expect(screen.getByText('Settings')).toBeTruthy();
  });

  it('lights the page showing in the accent', () => {
    renderMenu({ activeRoute: 'Achievements' });
    expect(screen.getByTestId('side-menu-Achievements')).toHaveProp('accessibilityState', {
      selected: true,
    });
    expect(screen.getByTestId('side-menu-FoodLibrary')).toHaveProp('accessibilityState', {
      selected: false,
    });
  });

  it('goes where a row says, with a selection tick', () => {
    const props = renderMenu();
    fireEvent.press(screen.getByTestId('side-menu-ExerciseLibrary'));
    expect(props.onNavigate).toHaveBeenCalledWith('ExerciseLibrary');
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it('closes from its close button and from a tap on the dimmed page', () => {
    const props = renderMenu();
    fireEvent.press(screen.getByTestId('side-menu-close'));
    fireEvent.press(screen.getByTestId('side-menu-backdrop'));
    expect(props.onClose).toHaveBeenCalledTimes(2);
  });

  it('rolls each button in from beyond the left edge, turning as it travels, from the start', () => {
    renderMenu();
    const circle = screen.getByTestId('side-menu-circle-Achievements');
    const [slide, turn] = StyleSheet.flatten(circle.props.style).transform as Record<
      string,
      unknown
    >[];
    // Closed values: off the screen to the left, turned back.
    expect(slide!.translateX).toBeLessThan(0);
    expect(String(turn!.rotate)).toMatch(/^-\d+deg$/);
  });

  it('only fades its rows under Reduce Motion -- nothing rolls', () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    renderMenu();
    const circle = screen.getByTestId('side-menu-circle-Achievements');
    expect(StyleSheet.flatten(circle.props.style).transform).toBeUndefined();
    expect(
      StyleSheet.flatten(screen.getByTestId('side-menu-row-Achievements').props.style),
    ).toHaveProperty('opacity');
  });
});

describe('the menu', () => {
  it("leaves Nutrition's rows out without Nutrition in the membership", () => {
    const routes = appMenuSectionsFor(false).flatMap((s) => s.items.map((i) => i.route));
    expect(routes).not.toContain('FoodLibrary');
    expect(routes).toContain('ExerciseLibrary');
    expect(appMenuSectionsFor(true)).toBe(APP_MENU_SECTIONS);
  });

  it("is the Trainer Workspace's own pages there", () => {
    expect(TRAINER_MENU_SECTIONS.flatMap((s) => s.items.map((i) => i.route))).toEqual([
      'TrainerClients',
      'TrainerActivity',
      'TrainerSessions',
      'TrainerClientForm',
    ]);
  });
});

describe('MenuButton', () => {
  it('is nothing where there is no side menu', () => {
    render(<MenuButton testID="menu" />);
    expect(screen.queryByTestId('menu')).toBeNull();
  });

  it('opens the menu', () => {
    jest.useFakeTimers();
    const open = jest.fn();
    render(
      <SideMenuContext.Provider value={{ open }}>
        <MenuButton testID="menu" />
      </SideMenuContext.Provider>,
    );
    fireEvent.press(screen.getByTestId('menu'));
    act(() => {
      jest.runAllTimers();
    });
    expect(open).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});
