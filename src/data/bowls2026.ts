// 2026-27 FBS bowl lineup (non-CFP) with conference tie-ins.
// Tie-ins: the CFP's delayed format change extended every non-CFP bowl's 2025 tie-ins for one more season
// (reported by FanSided / Yahoo Sports, 2026). Pecking order is approximate (bowl order below = selection order).
// Dates and some G5 slots are estimates; conflicting sources are noted per bowl.
// Slot codes: conference ids from schools2026.json, plus 'g5' = any of aac/cusa/mac/mw/sbc, 'any' = at-large.

export interface BowlDef {
  name: string; city: string; day: number;
  slots: [string[], string[]]; // each slot lists the conferences that may fill it, in priority order
  confidence: 'reported' | 'estimate'; note?: string;
}

// day index since Jan 1 2026 (same numbering as ruleset2026.dayOf; defined here to avoid an import cycle)
const d = (m: number, day: number) => Math.round((Date.UTC(m === 1 ? 2027 : 2026, m - 1, day) - Date.UTC(2026, 0, 1)) / 86400000);

export const BOWLS_2026: BowlDef[] = [
  { name: 'Citrus Bowl', city: 'Orlando, FL', day: d(1, 2), slots: [['b1g'], ['sec']], confidence: 'reported' },
  { name: 'ReliaQuest Bowl', city: 'Tampa, FL', day: d(12, 31), slots: [['b1g'], ['sec']], confidence: 'reported' },
  { name: 'Gator Bowl', city: 'Jacksonville, FL', day: d(12, 30), slots: [['acc'], ['sec']], confidence: 'reported' },
  { name: 'Alamo Bowl', city: 'San Antonio, TX', day: d(12, 29), slots: [['big12'], ['pac12']], confidence: 'reported', note: 'Former Pac-12 slot kept; filled from the current Pac-12.' },
  { name: 'Holiday Bowl', city: 'San Diego, CA', day: d(12, 30), slots: [['acc'], ['pac12']], confidence: 'reported' },
  { name: 'Las Vegas Bowl', city: 'Las Vegas, NV', day: d(12, 31), slots: [['b1g'], ['pac12', 'sec']], confidence: 'reported', note: 'Sources conflict: Big Ten vs Pac-12 (FanSided, Yahoo) or Pac-12 vs SEC (Athlon projections).' },
  { name: 'Pop-Tarts Bowl', city: 'Orlando, FL', day: d(12, 29), slots: [['acc'], ['big12']], confidence: 'reported' },
  { name: 'Texas Bowl', city: 'Houston, TX', day: d(12, 31), slots: [['big12'], ['sec']], confidence: 'reported' },
  { name: 'Music City Bowl', city: 'Nashville, TN', day: d(12, 30), slots: [['b1g'], ['sec']], confidence: 'reported' },
  { name: "Duke's Mayo Bowl", city: 'Charlotte, NC', day: d(1, 2), slots: [['acc'], ['b1g', 'sec']], confidence: 'reported', note: 'Sources conflict: ACC vs Big Ten in even years (Wikipedia; 2026 projections) or ACC vs SEC (FanSided). Big Ten used first.' },
  { name: 'Liberty Bowl', city: 'Memphis, TN', day: d(12, 31), slots: [['big12'], ['sec']], confidence: 'reported' },
  { name: 'Sun Bowl', city: 'El Paso, TX', day: d(12, 31), slots: [['acc'], ['pac12']], confidence: 'reported' },
  { name: 'Pinstripe Bowl', city: 'Bronx, NY', day: d(12, 26), slots: [['acc'], ['b1g']], confidence: 'reported' },
  { name: 'Rate Bowl', city: 'Phoenix, AZ', day: d(12, 26), slots: [['big12'], ['b1g']], confidence: 'reported' },
  { name: 'Birmingham Bowl', city: 'Birmingham, AL', day: d(12, 28), slots: [['sec', 'acc'], ['aac']], confidence: 'reported', note: 'Listed as ACC/SEC/American.' },
  { name: 'Fenway Bowl', city: 'Boston, MA', day: d(12, 27), slots: [['acc'], ['aac']], confidence: 'reported' },
  { name: 'Military Bowl', city: 'Annapolis, MD', day: d(12, 27), slots: [['acc'], ['aac']], confidence: 'reported' },
  { name: 'First Responder Bowl', city: 'Dallas, TX', day: d(12, 26), slots: [['aac'], ['acc', 'big12']], confidence: 'reported', note: 'Listed as American/ACC/Big 12.' },
  { name: 'Independence Bowl', city: 'Shreveport, LA', day: d(12, 26), slots: [['big12'], ['pac12', 'aac']], confidence: 'reported', note: 'Sources conflict: Big 12 vs Pac-12 (Yahoo) or American (College Football News).' },
  { name: 'Armed Forces Bowl', city: 'Fort Worth, TX', day: d(12, 26), slots: [['aac'], ['cusa']], confidence: 'reported', note: 'American and C-USA slots rotate with the Hawai\'i Bowl.' },
  { name: 'Arizona Bowl', city: 'Tucson, AZ', day: d(12, 29), slots: [['mw'], ['mac', 'g5']], confidence: 'estimate', note: 'Mountain West slot reported; opponent slot estimated.' },
  { name: 'Hawai\'i Bowl', city: 'Honolulu, HI', day: d(12, 24), slots: [['mw'], ['cusa', 'aac']], confidence: 'reported' },
  { name: 'Famous Idaho Potato Bowl', city: 'Boise, ID', day: d(12, 22), slots: [['mac'], ['mw']], confidence: 'reported' },
  { name: 'New Mexico Bowl', city: 'Albuquerque, NM', day: d(12, 19), slots: [['mw'], ['cusa', 'g5']], confidence: 'estimate', note: 'Mountain West slot reported; opponent slot estimated.' },
  { name: '68 Ventures Bowl', city: 'Mobile, AL', day: d(12, 23), slots: [['sbc', 'mac'], ['cusa', 'mac', 'sbc']], confidence: 'reported', note: 'Listed as C-USA/MAC/Sun Belt.' },
  { name: 'Myrtle Beach Bowl', city: 'Conway, SC', day: d(12, 19), slots: [['sbc', 'cusa'], ['mac', 'cusa', 'sbc']], confidence: 'reported', note: 'C-USA, MAC and Sun Belt tie-ins.' },
  { name: 'Camellia Bowl', city: 'Montgomery, AL', day: d(12, 20), slots: [['sbc'], ['mac']], confidence: 'estimate' },
  { name: 'Bahamas Bowl', city: 'Nassau, Bahamas', day: d(12, 22), slots: [['cusa'], ['mac']], confidence: 'estimate' },
  { name: 'Cure Bowl', city: 'Orlando, FL', day: d(12, 19), slots: [['g5'], ['g5']], confidence: 'reported', note: 'Group of Five slots (American, C-USA, MAC, MW, Sun Belt).' },
  { name: 'Frisco Bowl', city: 'Frisco, TX', day: d(12, 22), slots: [['g5'], ['g5']], confidence: 'reported', note: 'Group of Five slots.' },
  { name: 'Boca Raton Bowl', city: 'Boca Raton, FL', day: d(12, 18), slots: [['g5'], ['g5']], confidence: 'reported', note: 'Group of Five slots.' },
  { name: 'Gasparilla Bowl', city: 'Tampa, FL', day: d(12, 18), slots: [['aac'], ['any']], confidence: 'estimate' },
  { name: 'Salute to Veterans Bowl', city: 'Montgomery, AL', day: d(12, 15), slots: [['sbc'], ['any']], confidence: 'estimate', note: 'Date reported (Dec. 15); tie-ins estimated.' },
  { name: 'Puerto Rico Bowl', city: 'San Juan, PR', day: d(12, 16), slots: [['mac'], ['any']], confidence: 'reported', note: 'New for 2026-27 with a MAC tie-in; some outlets call it the San Juan Bowl.' },
];

export const G5 = ['aac', 'cusa', 'mac', 'mw', 'sbc'];
/** Independents fill the tie-in pools they actually draw from. */
export const IND_POOL: Record<string, string> = { 'notre-dame': 'acc', uconn: 'aac' };
