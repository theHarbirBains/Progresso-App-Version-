import type { TrainerClient } from '../lib/api';
import { trainerClientStatusLabel } from './trainerLabels';

const CLIENT = 'client-1';

function client(overrides: Partial<TrainerClient>): TrainerClient {
  return {
    clientId: CLIENT,
    inviteId: null,
    email: null,
    status: 'active',
    awaitingClaim: false,
    source: 'managed',
    displayName: 'Sam',
    birthday: null,
    heightValue: null,
    heightUnit: 'cm',
    weightValue: null,
    weightUnit: 'kg',
    ...overrides,
  };
}

describe('trainerClientStatusLabel', () => {
  it('says a tracked client is not on Progresso yet, until they claim their history', () => {
    expect(trainerClientStatusLabel(client({ awaitingClaim: true }))).toBe('Not on Progresso yet');
  });

  it('shows an invite that is still waiting for its person as sent', () => {
    expect(
      trainerClientStatusLabel(
        client({ clientId: null, inviteId: 'i1', email: 'pat@x.co', status: 'invited' }),
      ),
    ).toBe('Invite sent');
  });

  it('says a pending client has not accepted yet', () => {
    expect(trainerClientStatusLabel(client({ status: 'pending', source: 'linked' }))).toBe(
      'Waiting for them to accept',
    );
  });

  it('distinguishes a managed account from a linked one', () => {
    expect(trainerClientStatusLabel(client({ source: 'managed' }))).toBe('Managed account');
    expect(trainerClientStatusLabel(client({ source: 'linked' }))).toBe('Linked account');
  });
});
