// Who runs Progresso and how to reach them, shown on the Privacy Policy and Terms of Service.
// Change these here; both pages update on the next API deploy, with no app release needed.
export const LEGAL_DETAILS = {
  /** Who runs Progresso: a person, until there's a registered business to name instead. */
  operator: 'Harbir Bains',
  /** Where people write about privacy, their data or these terms. */
  contactEmail: 'harbir.bs@gmail.com',
  /** The law that governs the terms. */
  governingLaw: 'the Province of Ontario and the federal laws of Canada that apply there',
  /** When the text last changed. */
  lastUpdated: 'November 26, 2026',
  /** When the Apple Health wording for health data kept in the account last changed (2026-12-05:
   * an iPhone alone's on-phone reads, and naps). */
  healthDataLastUpdated: 'December 5, 2026',
  /** When the Oura Ring wording last changed (2026-12-05: naps). */
  ouraLastUpdated: 'December 5, 2026',
} as const;
