import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { createGroup, listTrainerClients } from '../lib/api';
import { readCoachedMuscles } from '../workouts/coachedGroupMuscles';
import { TrainerGroupStartScreen } from './TrainerGroupStartScreen';

jest.mock('../auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('../lib/api', () => ({
  createGroup: jest.fn(),
  listTrainerClients: jest.fn(),
}));
jest.mock('../progress/useProgressTheme', () => ({
  useProgressTheme: () => ({ theme: { accent: '#3DDC97', onAccent: '#000000' } }),
}));

const mockNavigate = jest.fn();
const mockReplace = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = { navigate: mockNavigate, replace: mockReplace, goBack: jest.fn() };

const sam = {
  clientId: 'client-1',
  inviteId: null,
  email: null,
  status: 'active',
  source: 'linked',
  awaitingClaim: false,
  displayName: 'Sam',
  birthday: null,
  heightValue: null,
  heightUnit: 'cm',
  weightValue: null,
  weightUnit: 'kg',
};
const ana = { ...sam, clientId: 'client-2', displayName: 'Ana', awaitingClaim: true };
const lee = { ...sam, clientId: 'client-3', displayName: 'Lee', status: 'pending' };

function renderScreen(clientIds?: string[]) {
  return render(
    <TrainerGroupStartScreen
      navigation={navigation}
      route={{ params: clientIds ? { clientIds } : undefined } as never}
    />,
  );
}

beforeEach(() => {
  jest.mocked(useAuth).mockReturnValue({ session: { access_token: 'token' } } as never);
  jest
    .mocked(listTrainerClients)
    .mockReset()
    .mockResolvedValue([sam, ana, lee] as never);
  jest.mocked(createGroup).mockReset().mockResolvedValue({ groupId: 'g1', skipped: [] });
  mockNavigate.mockClear();
  mockReplace.mockClear();
});

describe('TrainerGroupStartScreen', () => {
  it('lists the clients you train -- with an account or tracked -- never one still waiting', async () => {
    renderScreen();
    expect(await screen.findByTestId('trainer-group-start-client-client-1')).toBeTruthy();
    expect(screen.getByTestId('trainer-group-start-client-client-2')).toBeTruthy();
    expect(screen.queryByTestId('trainer-group-start-client-client-3')).toBeNull();
    // Nobody chosen yet: nothing to start.
    expect(screen.getByTestId('trainer-group-start-go')).toBeDisabled();
  });

  it('starts a group of the clients chosen, alone, and opens it', async () => {
    renderScreen();
    fireEvent.press(await screen.findByTestId('trainer-group-start-client-client-1'));
    fireEvent.press(screen.getByTestId('trainer-group-start-client-client-2'));
    fireEvent.changeText(screen.getByTestId('trainer-group-start-name'), '  Bootcamp ');
    expect(screen.getByTestId('trainer-group-start-go')).toHaveTextContent(/Start with 2 Clients/);

    await act(async () => {
      fireEvent.press(screen.getByTestId('trainer-group-start-go'));
    });

    expect(createGroup).toHaveBeenCalledWith('token', {
      name: 'Bootcamp',
      clientsOnly: true,
      clientIds: ['client-2', 'client-1'],
    });
    expect(mockReplace).toHaveBeenCalledWith('GroupSession', { groupId: 'g1' });
  });

  it('remembers the muscle groups picked, for Add Exercise to open on their last time', async () => {
    renderScreen(['client-1']);
    await screen.findByTestId('trainer-group-start-client-client-1');
    fireEvent.press(screen.getByTestId('trainer-group-start-muscle-chest'));
    fireEvent.press(screen.getByTestId('trainer-group-start-muscle-back'));
    fireEvent.press(screen.getByTestId('trainer-group-start-muscle-chest'));
    fireEvent.press(screen.getByTestId('trainer-group-start-muscle-quads'));
    expect(screen.getByTestId('trainer-group-start-muscle-back')).toBeSelected();
    expect(screen.getByTestId('trainer-group-start-muscle-chest')).not.toBeSelected();

    await act(async () => {
      fireEvent.press(screen.getByTestId('trainer-group-start-go'));
    });

    expect(await readCoachedMuscles('g1')).toEqual(['back', 'quadriceps']);
    expect(mockReplace).toHaveBeenCalledWith('GroupSession', { groupId: 'g1' });
  });

  it("opens with a client's page's client ticked, and picks everyone at once", async () => {
    renderScreen(['client-1']);
    expect(await screen.findByTestId('trainer-group-start-go')).toHaveTextContent(
      /Start with 1 Client/,
    );
    fireEvent.press(screen.getByTestId('trainer-group-start-all'));
    expect(screen.getByTestId('trainer-group-start-go')).toHaveTextContent(/Start with 2 Clients/);
    fireEvent.press(screen.getByTestId('trainer-group-start-all'));
    expect(screen.getByTestId('trainer-group-start-go')).toBeDisabled();
  });

  it('names anyone who could not be added, and says why it could not start', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    jest.mocked(createGroup).mockResolvedValueOnce({ groupId: 'g1', skipped: ['client-1'] });
    renderScreen(['client-1', 'client-2']);
    await screen.findByTestId('trainer-group-start-client-client-1');
    await act(async () => {
      fireEvent.press(screen.getByTestId('trainer-group-start-go'));
    });
    expect(alert).toHaveBeenCalledWith('Some clients were not added', 'Sam couldn’t be added.');

    jest
      .mocked(createGroup)
      .mockRejectedValueOnce(new Error('None of these clients could be added'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('trainer-group-start-go'));
    });
    expect(alert).toHaveBeenLastCalledWith(
      'Could not start the group workout',
      'None of these clients could be added',
    );
    alert.mockRestore();
  });

  it('needs a name', async () => {
    renderScreen(['client-1']);
    await screen.findByTestId('trainer-group-start-client-client-1');
    fireEvent.changeText(screen.getByTestId('trainer-group-start-name'), '   ');
    expect(screen.getByTestId('trainer-group-start-go')).toBeDisabled();
  });

  it('offers Add Client when there is no one to train yet', async () => {
    jest.mocked(listTrainerClients).mockResolvedValue([lee] as never);
    renderScreen();
    fireEvent.press(await screen.findByTestId('trainer-group-start-add'));
    expect(mockNavigate).toHaveBeenCalledWith('TrainerClientForm');
  });
});
