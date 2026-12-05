import { privacyPolicyHtml } from './privacy-policy';

describe('the Privacy Policy’s Apple Health wording', () => {
  it('says steps never leave the phone while no health data is kept', () => {
    const page = privacyPolicyHtml(false);
    expect(page).toContain("Your steps are read on your phone each time they're shown");
    expect(page).not.toContain('keeps them in your Progresso account');
    expect(page).toContain('Last updated November 26, 2026');
  });

  it('says what is read and kept, and who sees it, once health data is kept', () => {
    const page = privacyPolicyHtml(true);
    expect(page).toContain('keeps them in your Progresso account');
    expect(page).toContain('Only you can see them: not your trainer');
    expect(page).toContain('from the last 90 days');
    expect(page).toContain('including in the background');
    expect(page).toContain('Progresso never writes to Apple Health');
    expect(page).toContain(
      'Disconnect Apple Health, and delete the health data kept in your account',
    );
    // An iPhone alone's measures are read on the phone and never kept; naps are part of sleep.
    expect(page).toContain('If you use Health with just your iPhone');
    expect(page).toContain('its stages, and any naps');
    expect(page).not.toContain('It reads nothing else from Apple Health');
    expect(page).toContain('Last updated December 5, 2026');
    expect(page).not.toContain('Oura Ring');
  });
});

describe('the Privacy Policy’s Oura wording', () => {
  it('appears only once an Oura Ring can be connected, and health data is kept', () => {
    expect(privacyPolicyHtml(false, true)).not.toContain('Oura Ring');
    expect(privacyPolicyHtml(true, false)).not.toContain('Oura Ring');
    expect(privacyPolicyHtml(true, true)).toContain('<strong>Oura Ring.</strong>');
  });

  it('says what is read, how it’s kept, who sees it and how to stop it', () => {
    const page = privacyPolicyHtml(true, true);
    expect(page).toContain('it never passes through your phone');
    expect(page).toContain('encrypted on our servers');
    expect(page).toContain('Only you can see them');
    expect(page).toContain('to train any AI');
    expect(page).toContain('withdraws our access at Oura and deletes everything kept from it');
    expect(page).toContain('Disconnect your Oura Ring, which deletes everything kept from it');
    expect(page).toContain('Last updated December 5, 2026');
  });
});
