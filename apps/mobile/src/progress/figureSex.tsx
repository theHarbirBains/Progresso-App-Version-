import { createContext, useContext, type ReactNode } from 'react';
import { figureSexFor } from '../exercises/MuscleBrowseStrip';
import { useProfileIfAny } from '../profile/profileContext';

// Whose figure the heat map is drawn on: the signed-in person's own (their profile's sex), unless
// a page showing someone else's training says theirs -- a trainer's view of a client.
const FigureGender = createContext<{ gender: string | null | undefined } | null>(null);

/** Draws every muscle figure inside on this person's figure (a woman's for a woman, a man's otherwise). */
export function FigureGenderProvider({
  gender,
  children,
}: {
  gender: string | null | undefined;
  children: ReactNode;
}) {
  return <FigureGender.Provider value={{ gender }}>{children}</FigureGender.Provider>;
}

/** The figure to draw: the page's person's where one is given, else the signed-in person's own. */
export function useFigureSex(): 'male' | 'female' {
  const shown = useContext(FigureGender);
  const own = useProfileIfAny()?.gender;
  return figureSexFor(shown ? shown.gender : own);
}
