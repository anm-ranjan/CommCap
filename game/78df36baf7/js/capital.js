// What only the capitalist side has: small businesses, a bank whose credit can run too hot, and big firms that a court can break up.
// You never order a private firm. You set the rules it plays by, and sometimes you go to court.
import { workshops, SHOP } from './learning.js';
import { next } from './rng.js';
import * as R from './rules.js';

const { round } = Math, sum = (a, f) => a.reduce((t, x) => t + f(x), 0), clamp = (v, a, b) => v < a ? a : v > b ? b : v, all = S => sum(S.groups, g => g.n), G = (S, id) => S.groups.find(g => g.id === id);
const like = (S, ids, v) => { for (const g of S.groups) if (ids === '*' || ids.includes(g.id)) g.trust = clamp(g.trust + v, 0, 100); };
export const SERVICE = { wage: 42, share: 0.05 }, LAW = { cost: 4000, wait: 28, sue: 3000, court: 24 };

/** Also used for games saved before these rules existed */
export function setupCapital(S) {
  S.money.service ??= 0; S.money.bank ??= 0; S.serv ??= { jobs: 8, hands: 0 }; S.bank ??= { credit: 6000, mood: 52, land: 1, bust: 0, h: [1] }; S.mono ??= 0.16; S.law ??= 0; S.suit ??= null; S.sued ??= -99;
  S.policy.reserve ??= 20; S.policy.stalls ??= false; S.bank.held ??= S.policy.reserve; S.bank.saved ??= 0; S.bank.lend ??= 0;
}

/** Small businesses: cafes, tailors, barbers, repairs. They live from what families have left over, and shrink where big shops take the trade. */
export function services(S) {
  const loose = S.policy.stalls ? 1.35 : 1; let got = 0;
  for (const g of S.groups) got += R.pay(S, g.id, 'service', Math.min(Math.max(0, S.money[g.id] - g.n * 110) * 0.012, g.n * 3) * loose * (1 - S.mono * 0.5));
  // Workshops of graduates sell abroad. They pay more than other small firms, and part of what they earn goes to the town.
  const shops = Math.min(workshops(S), S.serv.hands); R.pay(S, 'abroad', 'service', shops * SHOP.earns); R.pay(S, 'service', 'state', shops * SHOP.earns * 0.2, 'Tax on workshops'); if (shops) for (const g of S.groups) if (g.serv) R.pay(S, 'service', g.id, (shops * SHOP.extra * g.serv) / S.serv.hands);
  got += workshops(S) * SERVICE.wage * 1.08;
  S.serv.jobs += clamp((got + (S.bank.lend || 0) * 0.5 + Math.max(0, S.money.service - 1500) * 0.05) / (SERVICE.wage * 1.08) - S.serv.jobs, -2, 0.5); S.serv.jobs = Math.max(0, S.serv.jobs);
  if (S.money.service > 5000) { const x = S.money.service - 5000; R.pay(S, 'service', 'shop', x * 0.6); R.pay(S, 'service', 'state', x * 0.2, 'Tax on profits'); R.pay(S, 'service', 'yara', x * 0.2); }
}
/** How thin the ice is, 0 to 1. What counts is the money the bank really holds, which follows your rule only slowly, because old loans run on. A bank that was rescued before gambles more. */
export const strain = S => clamp((S.bank.credit / 75000) * (S.bank.land - 0.6) * (1.35 - S.bank.held / 60) * (1 + 0.25 * S.bank.saved), 0, 1);
/** How hard the brake bites, 0 to 1: to reach a stricter rule the bank must call loans in, and that hurts most when the town lives on credit. */
export const squeeze = S => S.bank.bust ? 0 : clamp((S.policy.reserve - S.bank.held) / 25, 0, 1.4) * clamp((strain(S) - 0.1) * 3, 0, 1);
/** Chance per week that everybody wants their savings back */
export const risk = S => Math.max(0, strain(S) - 0.3) * 0.09 + squeeze(S) * 0.03;
/** Credit grows while everybody is hopeful, land gets dearer, and dear land makes everybody hopeful. Until it does not. */
export function bank(S) {
  const B = S.bank, P = S.policy;
  if (B.bust > 0) B.bust--; const calm = B.bust === 0, sq = squeeze(S), lend = calm ? round(B.mood / 100 * Math.max(0, 64 - P.reserve) / 44 * 900 * (1 + 0.3 * B.saved) * (1 - 0.6 * Math.min(1, sq))) : 0;
  B.held += clamp(P.reserve - B.held, -1.5, 0.5); if (sq > 0.25) R.tell(S, 'squeeze', 'The bank is calling in loans to meet your new rule. Builders stop work, and owners sell land to pay.', 'bad', 'karel', 40);
  B.lend = lend; if (lend) { R.pay(S, 'bank', 'build', lend * 0.45); R.pay(S, 'bank', 'shop', lend * 0.3); R.pay(S, 'bank', 'service', lend * 0.25); S.build.work += lend / 90; B.credit += lend; }
  const due = B.credit * (calm ? 0.0075 : 0.014); let back = 0; for (const [k, f] of [['owners', 0.3], ['shop', 0.3], ['yara', 0.25], ['build', 0.15]]) back += R.pay(S, k, 'bank', Math.min(Math.max(0, S.money[k] - 1500), due * f)); B.credit = Math.max(0, B.credit - back);
  const goal = calm ? 1 + B.credit / 110000 + (B.mood - 50) / 160 - sq * 0.35 : 0.78, was = B.land; B.land += (goal - B.land) * (calm ? 0.035 : 0.09);
  B.mood = clamp(B.mood + (B.land - was) * 60 + (R.approval(S) - 50) * 0.004 + (next(S) - 0.49) * 1.6 + (S.world < 0.8 ? -0.15 : 0) + (60 - B.mood) * 0.004 - sq * 0.5, 5, 98);
  if (S.week % 4 === 0) { B.h.push(round(B.land * 100) / 100); if (B.h.length > 48) B.h.shift(); }
  if (B.land > 1.08 && calm) { const x = B.credit * 0.009 * Math.min(1, (B.land - 1.08) * 4); R.pay(S, 'bank', 'state', x, 'Tax on land sales'); B.credit += round(x) > 0 ? round(x) * 0.5 : 0; } // buyers pay it with borrowed money
  if (calm && strain(S) > 0.34) R.tell(S, 'bubble', `Karel Voss: "The same plot on the river was sold three times this month." The bank in ${R.townName(S)} may crash. ${S.policy.reserve > B.held + 5 ? 'Your stricter rule needs some months to work.' : 'Make it keep more money back, in small steps.'}`, 'bad', 'karel', 60);
  if (calm && !S.ask && !S.todo && S.week - S.lastAsk > 5 && S.week > 60 && next(S) < risk(S)) { B.pulled = sq > 0.15; S.ask = { id: 'bankrun', w: S.week }; S.lastAsk = S.week; }
}
/** Big firms buy the small ones. Cheap imports and high profit taxes slow them down, a law with courts stops them. */
export function bigFirms(S) {
  const P = S.policy, held = S.law && S.week >= S.law, pace = 0.00138 * (held ? 0.25 : 1) * (P.tariff > 40 ? 1.2 : P.tariff < 20 ? 0.75 : 1) * (P.stalls ? 0.7 : 1); S.mono = clamp(S.mono + pace, 0, 0.9);
  if (S.law === S.week) R.say(S, 'The competition law is in force. You can now take a firm that has grown too large to court.', 'good');
  const x = Math.max(0, S.mono - 0.25) * S.money.shop * 0.02; R.pay(S, 'shop', 'yara', Math.min(x, Math.max(0, S.money.shop - 4000)));
  if (S.mono > 0.42) R.tell(S, 'mono', 'Ines Falcato: "Belmonte Stores opened next door and sells below cost. When I am gone, watch the prices."', 'bad', 'ines', 80);
  if (S.suit && S.week >= S.suit.w) { const won = next(S) < S.suit.p; S.suit = null; S.sued = S.week; if (won) { S.mono *= 0.4; like(S, ['yara'], -8); like(S, ['ines', 'tomas', 'palesa'], 5); R.say(S, 'The court has split Belmonte Stores into four. Small shops reopen, and prices start to fall.', 'good'); } else { like(S, ['ines'], -4); R.say(S, 'The court finds no proof against Belmonte Stores. You may try again in a year.', 'bad'); } }
}
/** What big shops add to every price, as a factor */
export const markup = S => 1 + Math.max(0, S.mono - 0.2) * 0.43;
/** Chance of winning in court now. The larger the firm, the plainer the case. */
export const chance = S => clamp(0.3 + S.mono * 0.75, 0.3, 0.85);

export function capitalNeeds(S, g, L) {
  const p = R.person(g.id); if (p.work === 'owner') { if (S.suit) L('work', 'suit', 18, {}); return; }
  L('cost', 'bigshop', Math.max(0, S.mono - 0.3) * 45, { up: round((markup(S) - 1) * 100) }); if (S.bank.bust) L('work', 'bust', (12 + (['build', 'shop'].includes(p.work) ? 12 : 0)) * (S.bank.hit || 1), {});
  L('work', 'squeeze', squeeze(S) * (['build', 'shop'].includes(p.work) ? 22 : 12), {}); if (!S.bank.bust && ['build', 'shop'].includes(p.work)) L('work', 'tight', Math.max(0, S.bank.held - 30) * 0.4, { held: round(S.bank.held) });
  L('home', 'land', Math.max(0, S.bank.land - 1.2) * 42, { up: round((S.bank.land - 1) * 100) });
}
export function capitalRemedies(S, x, add) {
  switch (x.why) {
    case 'bigshop': if (!S.law) add('law', 'Pass a competition law', ['budget', 'rules'], null, true); else if (S.week >= S.law && !S.suit && S.week - S.sued >= 48) add('sue', 'Take Belmonte Stores to court', ['budget', 'rules'], T => { T.mono *= 0.4; }); if (!S.policy.stalls) add('stalls', 'Let small businesses use the squares', ['budget', 'rules'], null, true); if (S.policy.tariff > 20) add('tariffdown', 'Lower the cloth tariff, so ships compete with the big stores', ['budget', 'tariff'], null, true); break;
    case 'bust': add('reserve', 'Let the bank lend more easily again', ['budget', 'reserve'], null, true); if (!S.policy.stalls) add('stalls', 'Let small businesses use the squares', ['budget', 'rules'], null, true); break;
    case 'land': add('reserve', 'Make the bank keep more money back, so land stops climbing', ['budget', 'reserve'], T => { T.bank.land = Math.min(T.bank.land, 1.15); }); break;
    case 'squeeze': add('reserve', 'Give the bank more time: ask it to keep back less', ['budget', 'reserve'], T => { T.policy.reserve = Math.round(T.bank.held / 10) * 10; }); break;
    case 'tight': add('reserve', 'Let the bank lend more easily', ['budget', 'reserve'], T => { T.bank.held = 30; }, true); break;
    case 'suit': add('drop', 'Drop the case. You can sue again in a year', ['budget', 'rules'], T => { T.suit = null; }); break;
  }
}
/** How hot the bank ran: a small bank falls quietly, a large one takes the town with it */
export const heat = S => clamp(S.bank.credit / 34000, 0.4, 2.2);
export const rescue = S => round((5000 + S.bank.credit * 0.5) / 500) * 500, shield = S => round((3000 + S.bank.credit * 0.25) / 500) * 500;
const bust = (S, w, land) => { S.bank.hit = heat(S); S.bank.bust = round(w * S.bank.hit); S.bank.mood = 18; S.bank.land *= land; S.serv.jobs *= 0.6; };
export const CAPITAL_ASKS = {
  bankrun: { opts: [
    S => { R.pay(S, 'state', 'bank', rescue(S), 'Bank rescue'); bust(S, 20, 0.9); S.bank.credit *= 0.8; S.bank.saved = Math.min(3, S.bank.saved + 1); like(S, ['yara'], 8); like(S, ['themba', 'palesa', 'amara', 'jonah', 'tomas', 'karel'], -5 * S.bank.hit); },
    S => { const x = shield(S); for (const g of S.groups) if (g.id !== 'yara') R.pay(S, 'state', g.id, x * g.n / all(S), 'Savings guaranteed'); for (const g of S.groups) R.pay(S, g.id, 'bank', S.money[g.id] * (g.id === 'yara' ? 0.4 : 0.06)); bust(S, 32, 0.8); S.bank.credit *= 0.5; S.bank.saved = 0; like(S, ['yara'], -8); like(S, ['karel', 'themba', 'palesa', 'ines'], -4 * S.bank.hit); },
    S => { for (const g of S.groups) R.pay(S, g.id, 'bank', S.money[g.id] * 0.32); bust(S, 48, 0.72); S.bank.credit *= 0.35; S.bank.saved = 0; like(S, '*', -8 * S.bank.hit); S.mono = Math.max(0.1, S.mono - 0.1); }] },
  gift: { side: 'market', can: S => !!S.suit && S.suit.w - S.week > 4, weight: () => 9, gap: 90, opts: [
    S => { R.pay(S, 'yara', 'state', Math.min(S.money.yara, 9000), 'Gift from Belmonte Stores'); S.suit = null; S.sued = S.week; like(S, ['yara'], 8); like(S, ['ines', 'rosa', 'nandi'], -7); }, S => { like(S, ['yara'], -3); }, S => { if (S.suit) S.suit.p = Math.min(0.95, S.suit.p + 0.15); like(S, ['yara'], -12); like(S, ['ines', 'rosa', 'themba', 'amara', 'palesa'], 3); }] },
};
/** undefined means: not mine, ask the shared rules */
export function actCapital(S, a) {
  switch (a.t) {
    case 'law': if (S.law) return 'The law is already passed.'; if (S.money.state < LAW.cost) return `Drafting it and setting up a court costs ${LAW.cost.toLocaleString('en')}.`; R.pay(S, 'state', 'rosa', LAW.cost, 'Courts'); S.law = S.week + LAW.wait; like(S, ['yara'], -10); like(S, ['ines'], 5); R.say(S, 'The council has passed a competition law. It takes seven months until the court can sit.', 'note'); return null;
    case 'drop': if (!S.suit) return 'No case is being heard.'; S.suit = null; S.sued = S.week; like(S, ['yara'], 4); like(S, ['ines'], -4); R.say(S, 'You have dropped the case against Belmonte Stores. The small shopkeepers had hoped for more.', 'note'); return null;
    case 'sue': if (!S.law) return 'There is no law to judge by. Pass a competition law first.'; if (S.week < S.law) return `The court is not ready yet. It opens in ${Math.ceil((S.law - S.week) / 4)} months.`; if (S.suit) return 'The case is already being heard.'; if (S.week - S.sued < 48) return `The court will not hear this again yet. Wait ${Math.ceil((48 - S.week + S.sued) / 4)} more months.`; if (S.mono < 0.25) return 'No firm is large enough to be a danger now.'; if (S.money.state < LAW.sue) return 'The town cannot pay the lawyers.'; R.pay(S, 'state', 'rosa', LAW.sue, 'Courts'); S.suit = { w: S.week + LAW.court, p: chance(S) }; R.say(S, 'The town takes Belmonte Stores to court. The judges need about six months.', 'note'); return null;
  }
  return undefined;
}
