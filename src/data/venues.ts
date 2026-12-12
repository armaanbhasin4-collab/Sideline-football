// Stadiums for the New Year's Six, the title game and non-CFP bowls.
// Venues are each game's long-standing home; 2026-27 confirmations noted in ruleset sources.
// The 2027 national championship is at Allegiant Stadium, Las Vegas (CFP announcement).

export interface Venue { stadium: string; city: string }

export const NY6: Record<string, Venue> = {
  'Rose Bowl': { stadium: 'Rose Bowl Stadium', city: 'Pasadena, CA' },
  'Sugar Bowl': { stadium: 'Caesars Superdome', city: 'New Orleans, LA' },
  'Orange Bowl': { stadium: 'Hard Rock Stadium', city: 'Miami Gardens, FL' },
  'Cotton Bowl': { stadium: 'AT&T Stadium', city: 'Arlington, TX' },
  'Fiesta Bowl': { stadium: 'State Farm Stadium', city: 'Glendale, AZ' },
  'Peach Bowl': { stadium: 'Mercedes-Benz Stadium', city: 'Atlanta, GA' },
};

/** Title-game sites known as of 2026. Later seasons show "TBA" rather than a guess. */
export const TITLE_GAME_SITES: Record<number, Venue> = {
  2026: { stadium: 'Allegiant Stadium', city: 'Las Vegas, NV' },
};

/** Semifinal pairs in the four-team era rotated in this order (2014-15 Rose/Sugar, then Orange/Cotton, then Fiesta/Peach). */
export const SEMI_ROTATION: [string, string][] = [['Rose Bowl', 'Sugar Bowl'], ['Orange Bowl', 'Cotton Bowl'], ['Fiesta Bowl', 'Peach Bowl']];
export function semiPair(season: number): [string, string] { return SEMI_ROTATION[(((season - 2014) % 3) + 3) % 3]; }

export const CELEBRATION_BOWL: Venue = { stadium: 'Mercedes-Benz Stadium', city: 'Atlanta, GA' };

export const venueLabel = (v?: Venue) => (v ? `${v.stadium} · ${v.city}` : undefined);
