// 2026-27 FBS bowl lineup (non-CFP) with conference tie-ins.
// Tie-ins: the CFP's delayed format change extended every non-CFP bowl's 2025 tie-ins for one more season
// (reported by FanSided / Yahoo Sports, 2026). Pecking order is approximate (bowl order below = selection order).
// Dates and some G5 slots are estimates; conflicting sources are noted per bowl.
// Slot codes: conference ids from schools2026.json, plus 'g5' = any of aac/cusa/mac/mw/sbc, 'any' = at-large.

export interface BowlDef {
  name: string; stadium?: string; city: string; day: number;
  slots: [string[], string[]]; // each slot lists the conferences that may fill it, in priority order
  confidence: 'reported' | 'estimate'; note?: string;
}

// day index since Jan 1 2026 (same numbering as ruleset2026.dayOf; defined here to avoid an import cycle)
const d = (m: number, day: number) => Math.round((Date.UTC(m === 1 ? 2027 : 2026, m - 1, day) - Date.UTC(2026, 0, 1)) / 86400000);

export const BOWLS_2026: BowlDef[] = [
  { name: 'Citrus Bowl', stadium: 'Camping World Stadium', city: 'Orlando, FL', day: d(1, 2), slots: [['b1g'], ['sec']], confidence: 'reported' },
  { name: 'ReliaQuest Bowl', stadium: 'Raymond James Stadium', city: 'Tampa, FL', day: d(12, 31), slots: [['b1g'], ['sec']], confidence: 'reported' },
  { name: 'Gator Bowl', stadium: 'EverBank Stadium', city: 'Jacksonville, FL', day: d(12, 30), slots: [['acc'], ['sec']], confidence: 'reported' },
  { name: 'Alamo Bowl', stadium: 'Alamodome', city: 'San Antonio, TX', day: d(12, 29), slots: [['big12'], ['pac12']], confidence: 'reported', note: 'Former Pac-12 slot kept; filled from the current Pac-12.' },
  { name: 'Holiday Bowl', stadium: 'Snapdragon Stadium', city: 'San Diego, CA', day: d(12, 30), slots: [['acc'], ['pac12']], confidence: 'reported' },
  { name: 'Las Vegas Bowl', stadium: 'Allegiant Stadium', city: 'Las Vegas, NV', day: d(12, 31), slots: [['b1g'], ['pac12', 'sec']], confidence: 'reported', note: 'Sources conflict: Big Ten vs Pac-12 (FanSided, Yahoo) or Pac-12 vs SEC (Athlon projections).' },
  { name: 'Pop-Tarts Bowl', stadium: 'Camping World Stadium', city: 'Orlando, FL', day: d(12, 29), slots: [['acc'], ['big12']], confidence: 'reported' },
  { name: 'Texas Bowl', stadium: 'NRG Stadium', city: 'Houston, TX', day: d(12, 31), slots: [['big12'], ['sec']], confidence: 'reported' },
  { name: 'Music City Bowl', stadium: 'Nissan Stadium', city: 'Nashville, TN', day: d(12, 30), slots: [['b1g'], ['sec']], confidence: 'reported' },
  { name: "Duke's Mayo Bowl", stadium: 'Bank of America Stadium', city: 'Charlotte, NC', day: d(1, 2), slots: [['acc'], ['b1g', 'sec']], confidence: 'reported', note: 'Sources conflict: ACC vs Big Ten in even years (Wikipedia; 2026 projections) or ACC vs SEC (FanSided). Big Ten used first.' },
  { name: 'Liberty Bowl', stadium: 'Simmons Bank Liberty Stadium', city: 'Memphis, TN', day: d(12, 31), slots: [['big12'], ['sec']], confidence: 'reported' },
  { name: 'Sun Bowl', stadium: 'Sun Bowl Stadium', city: 'El Paso, TX', day: d(12, 31), slots: [['acc'], ['pac12']], confidence: 'reported' },
  { name: 'Pinstripe Bowl', stadium: 'Yankee Stadium', city: 'Bronx, NY', day: d(12, 26), slots: [['acc'], ['b1g']], confidence: 'reported' },
  { name: 'Rate Bowl', stadium: 'Chase Field', city: 'Phoenix, AZ', day: d(12, 26), slots: [['big12'], ['b1g']], confidence: 'reported' },
  { name: 'Birmingham Bowl', stadium: 'Protective Stadium', city: 'Birmingham, AL', day: d(12, 28), slots: [['sec', 'acc'], ['aac']], confidence: 'reported', note: 'Listed as ACC/SEC/American.' },
  { name: 'Fenway Bowl', stadium: 'Fenway Park', city: 'Boston, MA', day: d(12, 27), slots: [['acc'], ['aac']], confidence: 'reported' },
  { name: 'Military Bowl', stadium: 'Navy-Marine Corps Memorial Stadium', city: 'Annapolis, MD', day: d(12, 27), slots: [['acc'], ['aac']], confidence: 'reported' },
  { name: 'First Responder Bowl', stadium: 'Gerald J. Ford Stadium', city: 'Dallas, TX', day: d(12, 26), slots: [['aac'], ['acc', 'big12']], confidence: 'reported', note: 'Listed as American/ACC/Big 12.' },
  { name: 'Independence Bowl', stadium: 'Independence Stadium', city: 'Shreveport, LA', day: d(12, 26), slots: [['big12'], ['pac12', 'aac']], confidence: 'reported', note: 'Sources conflict: Big 12 vs Pac-12 (Yahoo) or American (College Football News).' },
  { name: 'Armed Forces Bowl', stadium: 'Amon G. Carter Stadium', city: 'Fort Worth, TX', day: d(12, 23), slots: [['aac'], ['cusa']], confidence: 'reported', note: 'American and C-USA slots rotate with the Hawai\'i Bowl.' },
  { name: 'Arizona Bowl', stadium: 'Arizona Stadium', city: 'Tucson, AZ', day: d(12, 29), slots: [['mw'], ['mac', 'g5']], confidence: 'estimate', note: 'Mountain West slot reported; opponent slot estimated.' },
  { name: 'Hawai\'i Bowl', stadium: 'Clarence T.C. Ching Athletics Complex', city: 'Honolulu, HI', day: d(12, 24), slots: [['mw'], ['cusa', 'aac']], confidence: 'reported' },
  { name: 'Famous Idaho Potato Bowl', stadium: 'Albertsons Stadium', city: 'Boise, ID', day: d(12, 22), slots: [['mac'], ['mw']], confidence: 'reported' },
  { name: 'New Mexico Bowl', stadium: 'University Stadium', city: 'Albuquerque, NM', day: d(12, 19), slots: [['mw'], ['cusa', 'g5']], confidence: 'estimate', note: 'Mountain West slot reported; opponent slot estimated.' },
  { name: '68 Ventures Bowl', stadium: 'Hancock Whitney Stadium', city: 'Mobile, AL', day: d(12, 23), slots: [['sbc', 'mac'], ['cusa', 'mac', 'sbc']], confidence: 'reported', note: 'Listed as C-USA/MAC/Sun Belt.' },
  { name: 'Myrtle Beach Bowl', stadium: 'Brooks Stadium', city: 'Conway, SC', day: d(12, 21), slots: [['sbc', 'cusa'], ['mac', 'cusa', 'sbc']], confidence: 'reported', note: 'C-USA, MAC and Sun Belt tie-ins.' },
  { name: 'Camellia Bowl', stadium: 'Cramton Bowl', city: 'Montgomery, AL', day: d(12, 20), slots: [['sbc'], ['mac']], confidence: 'estimate' },
  { name: 'Bahamas Bowl', stadium: 'Thomas A. Robinson National Stadium', city: 'Nassau, Bahamas', day: d(12, 22), slots: [['cusa'], ['mac']], confidence: 'estimate' },
  { name: 'Cure Bowl', stadium: 'Acrisure Bounce House', city: 'Orlando, FL', day: d(12, 19), slots: [['g5'], ['g5']], confidence: 'reported', note: 'Group of Five slots (American, C-USA, MAC, MW, Sun Belt).' },
  { name: 'Frisco Bowl', stadium: 'Toyota Stadium', city: 'Frisco, TX', day: d(12, 22), slots: [['g5'], ['g5']], confidence: 'reported', note: 'Group of Five slots.' },
  { name: 'Boca Raton Bowl', stadium: 'Flagler Credit Union Stadium', city: 'Boca Raton, FL', day: d(12, 18), slots: [['g5'], ['g5']], confidence: 'reported', note: 'Group of Five slots.' },
  { name: 'Gasparilla Bowl', stadium: 'Raymond James Stadium', city: 'Tampa, FL', day: d(12, 18), slots: [['aac'], ['any']], confidence: 'estimate' },
  { name: 'Salute to Veterans Bowl', stadium: 'Cramton Bowl', city: 'Montgomery, AL', day: d(12, 15), slots: [['sbc'], ['any']], confidence: 'estimate', note: 'Date reported (Dec. 15); tie-ins estimated.' },
  { name: 'New Orleans Bowl', stadium: 'Caesars Superdome', city: 'New Orleans, LA', day: d(12, 19), slots: [['sbc'], ['cusa', 'g5']], confidence: 'estimate', note: 'On the 2026-27 schedule (CBS Sports); date and tie-ins estimated from past years.' },
  { name: 'GameAbove Sports Bowl', stadium: 'Ford Field', city: 'Detroit, MI', day: d(12, 26), slots: [['mac'], ['b1g', 'any']], confidence: 'estimate', note: 'Not confirmed for 2026-27; kept on its 2025 tie-ins, which were extended a year.' },
  { name: 'Puerto Rico Bowl', city: 'San Juan, PR', day: d(12, 16), slots: [['mac'], ['any']], confidence: 'reported', note: 'New for 2026-27 with a MAC tie-in; some outlets call it the San Juan Bowl.' },
];

export const G5 = ['aac', 'cusa', 'mac', 'mw', 'sbc'];
/** Independents fill the tie-in pools they actually draw from. */
export const IND_POOL: Record<string, string> = { 'notre-dame': 'acc', uconn: 'aac' };
