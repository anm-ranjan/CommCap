// What residents say. Text only: picks lines from the state, changes nothing.
import { IND, wellbeing } from './rules.js';

// [when it is good, when it is bad] for each of: independent, capitalist bloc, communist bloc
const LINES = {
  income: {
    null: ['Work at {place} is steady and I can put a little aside.', 'I work at {place} until dark and the money is gone by the middle of the month.'],
    cap: ['I changed jobs twice this year and earned more each time. {place} has to compete for me now.', 'They call it a flexible contract. Some weeks {place} needs me for six days, some weeks for none.'],
    com: ['The wage at {place} is fixed and it is fair, and nobody has been let go.', 'Everyone at {place} is paid the same small amount, whoever does the work. I have stopped staying late.'],
  },
  equality: {
    null: ['Around here the doctor and the driver still live on the same street.', 'There is one paved road here, and it goes to the big houses.'],
    cap: ['The new tax pays for the school bus. You can feel the gap closing.', 'From my window I can see a tower with a pool on the roof. {Kin} sleeps in the kitchen.'],
    com: ['The director queues behind me for bread. I like that more than I expected.', 'They say we are all equal. Then a car with curtains drives past the queue.'],
  },
  care: {
    null: ['The clinic knows my name and {kin} was seen the same day.', 'The nearest doctor is a day away. We wait and hope.'],
    cap: ['The insurance paid for {kin}, all of it. I had not dared to ask.', '{Kin} needed treatment. I read the bill three times, then I sold the car.'],
    com: ['{Kin} was ill for a month. We never saw a bill, and we never worried about the flat.', 'The hospital is free. It is also out of medicine.'],
  },
  goods: {
    null: ['The market is full this season.', 'We mend everything twice now, because there is nothing to replace it with.'],
    cap: ['There are eleven kinds of soap. I stood there laughing.', 'The shops are full. I walk through them the way you walk through a museum.'],
    com: ['The shelves are filled on Mondays now, as they promised.', 'I queued two hours for shoes and came home with a lamp. You take what there is.'],
  },
  freedom: {
    null: ['I said what I think of the council at the meeting, and they wrote it down.', 'We lower our voices when the governor’s people come by.'],
    cap: ['I wrote to the paper about {place} and they printed every word.', 'You may say anything here, unless {place} employs you.'],
    com: ['The workers’ council read out my complaint, and then they fixed it.', 'A colleague made a joke about the plan. His desk is empty this week.'],
  },
  safety: {
    null: ['I walk home at night without thinking about it.', 'We sleep in the back room, away from the windows.'],
    cap: ['There is light in every street now, and guards at the station.', 'Those who can pay have guards. The rest of us have a dog.'],
    com: ['Nobody locks a door in our building.', 'There are patrols on every corner. I am not sure whom they are protecting.'],
  },
};
const NEWS = {
  conquest: 'The soldiers came through on a Tuesday. {Kin} still will not go near the square.',
  alliance: 'We called for help and it came. Now their flag hangs beside ours.',
  choice: 'We voted to join. I stood in line with {kin} and we argued all the way home.',
  defended: 'We held them off. I know some of the names on the new wall.',
  revolt: 'We sent them home, all of them. Tomorrow we have to work out how to live without them.',
  relief: 'Trucks arrived last week with repairs and supplies. Somebody noticed us.',
  'trade-cap': 'Their investors bought half the harbour. There are jobs, and there are new fences.',
  'trade-com': 'Their engineers built a school here. The teachers came with it, and so did the textbooks.',
  'guard-cap': 'Foreign soldiers are camped by the road. They tip well and they do not leave.',
  'guard-com': 'Foreign soldiers are camped by the road. They helped with the harvest and they count who comes and goes.',
  drought: 'It has not rained since spring. The price of flour goes up every week.',
  boom: 'Someone struck ore in the hills and suddenly everybody is hiring.',
  epidemic: 'The fever reached our street. The school is a ward now.',
  strike: 'We walked out of {place} together. I have never been so frightened or so proud.',
  harvest: 'It is the best harvest I can remember. We gave some away.',
};
export const HEADLINES = { drought: 'Drought in {t}', boom: 'A mining boom in {t}', epidemic: 'An epidemic in {t}', strike: 'A general strike in {t}', harvest: 'A record harvest in {t}' };
const fill = (s, r) => { const x = s.replace(/{place}/g, r.place).replace(/{kin}/g, r.kin).replace(/{Kin}/g, r.kin[0].toUpperCase() + r.kin.slice(1)); return x[0].toUpperCase() + x.slice(1).replace(/([.!?] )([a-z])/g, (_, a, b) => a + b.toUpperCase()); };

/** One resident now: a recent event, the best thing in their life and the worst. */
export function voice(t, r) {
  const key = String(t.owner), order = IND.map((k, i) => ({ k, v: t.lives[i], w: (t.lives[i] - 50) * (1 + t.values[i] / 6) })).sort((a, b) => b.w - a.w);
  const best = order[0], worst = order[5], out = [];
  if (t.story && NEWS[t.story]) out.push(NEWS[t.story]);
  if (best.v >= 55) out.push(LINES[best.k][key][0]);
  if (worst.v < 48) out.push(LINES[worst.k][key][1]);
  if (!out.length) out.push('An ordinary week. I will take it.');
  return { text: fill(out.join(' '), r), mood: mood(t) };
}
export const mood = t => { const w = wellbeing(t) - (t.unrest > 60 ? 8 : 0); return w >= 60 ? 'doing well' : w >= 51 ? 'getting by' : w >= 40 ? 'struggling' : 'desperate'; };

// Portraits: skin, hair colour, hair style, clothes
const FACE = {
  norrhaven: ['#f3cdb0', '#d9a441', 'bun', '#39737a'], calderra: ['#d9a27c', '#4a342b', 'cap', '#7a8f4e'], isquera: ['#b97a50', '#1f1a1a', 'short', '#e0702f'],
  tamoro: ['#a9683f', '#2a1c18', 'curly', '#5fa8a4'], brennmark: ['#f0c4a4', '#9a9a94', 'cap', '#8a3b46'], halvorn: ['#edc3a6', '#c9c4ba', 'scarf', '#b5495b'],
  sahrane: ['#b0764c', '#211a18', 'wrap', '#e9ddc3'], umbeya: ['#70452e', '#17110f', 'curly', '#f4f1e6'], zanthe: ['#6b412b', '#17110f', 'helmet', '#4f5f63'],
  ardesh: ['#d8a67f', '#2b1b1a', 'long', '#6a4d7c'], sundhara: ['#a56a43', '#17110f', 'helmet', '#2f8f7b'], siverna: ['#eabf9f', '#b9b2a6', 'scarf', '#3f6c94'],
  haelin: ['#efc79f', '#1a1717', 'short', '#dfe7e6'], maluwa: ['#c28a5c', '#1d1614', 'bun', '#d9596a'], corraline: ['#efbf9c', '#a5532d', 'long', '#c8a24a'],
};
export function portrait(t) {
  const [skin, hair, style, top] = FACE[t.id] || ['#d9a27c', '#333', 'short', '#567'], m = mood(t);
  const mouth = { 'doing well': 'M40 61q10 10 20 0', 'getting by': 'M41 63q9 4 18 0', struggling: 'M42 65h16', desperate: 'M41 67q9-7 18 0' }[m];
  const brow = m === 'desperate' ? 'M33 42l10-4M67 42l-10-4' : m === 'struggling' ? 'M33 41l10-2M67 41l-10-2' : 'M33 40q5-4 10-1M67 40q-5-4-10-1';
  const back = { long: `<path d="M24 46q0-28 26-28t26 28v36H24z" fill="${hair}"/>`, curly: `<path d="M20 44a30 28 0 0 1 60 0q2 14-8 18H28q-10-4-8-18z" fill="${hair}"/>`, bun: `<circle cx="50" cy="14" r="10" fill="${hair}"/>`, scarf: `<path d="M22 46q0-30 28-30t28 30q0 30-28 34-28-4-28-34z" fill="${top}"/>`, wrap: `<path d="M22 44q0-28 28-28t28 28l-4 34H26z" fill="${top}"/>` }[style] || '';
  const front = { cap: `<path d="M27 38q0-20 23-20t23 20z" fill="${top}"/><path d="M48 36h32q0 6-6 6H48z" fill="#2b3d3f"/>`, helmet: `<path d="M25 38q0-23 25-23t25 23z" fill="#f0b63a"/><path d="M22 36h56v5H22z" fill="#d89a22"/>`, wrap: `<path d="M27 40q4-20 23-20t23 20q-23-9-46 0z" fill="${top}"/><path d="M27 35q23-10 46 0" stroke="#c9b894" stroke-width="2" fill="none"/>`, scarf: `<path d="M29 42q4-19 21-19t21 19q-9-11-21-11t-21 11z" fill="${hair}"/>` }[style] || `<path d="M27 46q-1-26 23-26t23 26q-5-13-16-14-14 5-24 1-5 4-6 13z" fill="${hair}"/>`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="var(--side)"/><circle cx="78" cy="22" r="34" fill="#fff" opacity=".18"/>${back}<path d="M10 100q2-22 28-24h24q26 2 28 24z" fill="${top}"/><path d="M10 100q2-22 28-24l4 24z" fill="#000" opacity=".12"/><path d="M42 66h16v12q-8 8-16 0z" fill="${skin}"/><path d="M42 72q8 6 16 0v4q-8 8-16 0z" fill="#000" opacity=".15"/><path d="M29 44q0-22 21-22t21 22q0 28-21 30-21-2-21-30z" fill="${skin}"/><path d="M29 44q0-22 21-22-13 10-11 26 1 18 11 26-21-2-21-30z" fill="#000" opacity=".07"/>${front}<path d="${brow}" stroke="${style === 'helmet' ? '#17110f' : hair}" stroke-width="2.6" stroke-linecap="round" fill="none"/><circle cx="39" cy="48" r="2.7" fill="#1d1a1a"/><circle cx="61" cy="48" r="2.7" fill="#1d1a1a"/><path d="M50 49l-3 8h5" stroke="#000" stroke-opacity=".25" stroke-width="2" fill="none"/><path d="${mouth}" stroke="#6b2a2a" stroke-width="2.8" stroke-linecap="round" fill="none"/></svg>`;
}
