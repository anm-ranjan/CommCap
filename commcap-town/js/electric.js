// Electric power: what homes and factories ask for, and how much of it there is. One unit is what one home needs.
import { POWER } from './rules.js';

export const HALL = 60, // one hall of a factory
  LOOM = 40, // each generation of looms, with a full crew
  PRICE = 0.4; // a week and unit
/** What one factory, the mill, and all of them ask for */
export const watts = (S, f) => (S.lots.find(l => l.id === f.lot).on ? HALL * f.size : 0);
export const millWatts = S => (LOOM * S.mill.level * S.mill.jobs) / 82;
export const factoryWatts = S => S.firms.reduce((t, f) => t + watts(S, f), millWatts(S));
/** The share that everybody gets of what they ask for, 0 to 1. Homes and factories share alike. homes: how many want power, last week's number if not given */
export const gridShare = (S, homes = S.life?.all?.appliances || 0) => Math.min(1, (S.power * POWER) / Math.max(1, homes + factoryWatts(S)));
/** Machines with power make more. Without a station every factory runs its own small steam engine. */
export const powered = S => 0.85 + 0.3 * gridShare(S);
