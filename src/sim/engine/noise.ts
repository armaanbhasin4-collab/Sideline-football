// Crowd noise on the road offense (pure; no world access). See ../venue.ts for how loud each stadium is.
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export type Comms = 'verbal' | 'signals' | 'wristband' | 'silent';
export const COMMS: Record<Comms, { label: string; desc: string; bust: number; falseStart: number }> = {
  verbal: { label: 'Verbal calls', desc: 'Full playbook and audibles. Most exposed to noise.', bust: 1, falseStart: 1 },
  signals: { label: 'Hand signals', desc: 'Signals from the sideline: far fewer busts, but a simpler menu costs a little on passing plays.', bust: 0.45, falseStart: 0.9 },
  wristband: { label: 'Wristbands', desc: 'Numbered call sheets: fewer busts, slower to the line (a few seconds off the clock each snap).', bust: 0.6, falseStart: 0.9 },
  silent: { label: 'Silent count', desc: 'Center\'s snap on a visual cue: cuts false starts sharply, linemen get off the ball a hair late.', bust: 0.85, falseStart: 0.4 },
};

/** In-game loudness right now: the crowd dies down in a blowout and roars in a close fourth quarter. */
export function liveNoise(crowd: number, homeMargin: number, quarter: number): number {
  let m = 1;
  if (homeMargin <= -17) m = 0.55; else if (homeMargin <= -9) m = 0.8;
  else if (homeMargin >= 24) m = 0.75;
  if (quarter >= 4 && Math.abs(homeMargin) <= 8) m *= 1.2;
  return clamp(crowd * m, 0, 1.15);
}

/** Per-snap chances for the road offense. `practiced` = crowd-noise emphasis in practice this week. */
export function noiseRisk(noise: number, comms: Comms = 'verbal', qbIq = 65, practiced = false) {
  const c = COMMS[comms] ?? COMMS.verbal;
  const prac = practiced ? 0.6 : 1;
  const iq = clamp(1 - (qbIq - 60) / 150, 0.65, 1.2);
  const bust = clamp(noise * noise * 0.1 * c.bust * prac * iq, 0, 0.12);
  const falseStart = clamp(noise * 0.036 * c.falseStart * (practiced ? 0.5 : 1), 0, 0.05);
  return { bust, falseStart };
}

