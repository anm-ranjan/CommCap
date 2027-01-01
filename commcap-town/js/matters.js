// What needs the player today, most pressing first. It only reads the state. It reports problems and never says which answer is best.
import * as Core from './core.js';
import * as Rules from './rules.js';
import * as F from './people.js';
import * as A from './arrivals.js';
import * as K from './capital.js';
import * as Foe from './politics.js';
import { MOOD } from './firms.js';
import { TURBINES, gridShare, growth, factoryWatts, coalShort, coalNeed } from './electric.js';
import { idling, longOut } from './life.js';
import { where } from './lenses.js';
import { reason, voice } from './stories.js';
import { clerks, shopsLack, hands } from './planned.js';
const R = { ...Rules, ...Core },
  num = v => Math.round(v).toLocaleString('en'),
  many = (n, one, more = one + 's') => `${num(n)} ${n === 1 ? one : more}`,
  months = w => Math.max(1, Math.round(w / 4)),
  inMonths = w => (w < 3 ? 'now' : `in ${many(months(w), 'month')}`);
const WORRY = {
  home: 'Homes worry people',
  work: 'Work and pay worry people',
  cost: 'Daily life is dear',
  health: 'Health worries people',
  learn: 'Schooling worries people',
  reach: 'Getting around is hard',
  faith: 'People feel left alone',
  rest: 'People miss rest and beauty',
  more: 'People want a better life',
};
/** One answer: which button it is, what it says, and why it may be impossible */
const opt = (go, v, text, small = '', off = false) => ({ go, v, text, small, off });
export function project(S, plan, d, text) {
  const no = R.block(S, plan, d);
  return opt('site', plan + (d ? ':' + d : ''), text || R.PLANS[plan].name, no || `about ${num(R.PLANS[plan].cost)}`, !!no);
}
/** Who suffers most from one need, so the right person speaks */
const feels = (S, k) => {
  const pain = g => R.needs(S, g).list.find(n => n.k === k)?.pain || 0;
  return S.groups.slice().sort((a, b) => pain(b) - pain(a))[0].id;
};
export function matters(S) {
  const list = [],
    plan = S.side === 'plan',
    people = R.population(S),
    left = R.TERM * S.term - S.week,
    add = (id, rank, who, title, text, opts, when = 'now') => list.push({ id, rank, who, title, text, opts, when });
  if (S.foe.power) {
    const sad = S.groups.slice().sort((a, b) => a.trust - b.trust)[0];
    add('foe', 99, sad.id, `${Foe.foe(S).name} governs now`, 'You lead the opposition. Visit people, expose failures and make promises, and the town can choose you again.', [
      opt('page', 'rival', 'Your campaign', 'What went wrong, and what you promise'),
      opt('lens', 'mood', 'See the mood', 'Where people are unhappy'),
    ], inMonths(left));
    return list;
  }
  if (S.part < 0.97)
    add('broke', 95, 'nandi', plan ? 'The treasury is empty' : 'The overdraft is nearly used up', `Only ${Math.round(S.part * 100)}% of wages and pensions are paid, and building sites wait.`, [
      opt('loan', '1', 'Borrow money', 'With conditions'),
      opt('page', 'budget', plan ? 'Change prices and pay' : 'Change taxes and spending', 'Works slowly, but costs no interest'),
    ]);
  for (const p of S.projects.filter(p => p.wait)) {
    const name = R.PLANS[p.plan].name,
      lack = Object.entries(R.shortfall(S, p)).filter(x => x[1] > 0),
      cost = lack.reduce((t, [g, n]) => t + R.openPrice(S, g, n) * n, 0);
    add('site' + p.id, lack.length || p.wait === 'money' ? 82 : 12, 'karel', `${name}: work stands still`, p.wait === 'money' ? 'The town has no money left for the next part.' : lack.length ? `There is no ${p.wait} in the yard.` : `The missing ${p.wait} is at sea.`, [
      ...(p.wait === 'money' ? [opt('loan', '1', 'Borrow money', 'With conditions')] : lack.length ? [opt('missing', p.id, 'Buy what is missing', `${num(cost)}, here in a month`, cost > S.money.state)] : []),
      opt('page', 'build', 'All building sites', 'Stop one, or let it wait'),
    ]);
  }
  for (const x of R.signs(S)) {
    const [title, text, who, opts] = {
      flood: ['High water is coming', 'The river will rise and may flood the low streets. A dredged river carries the water past the town.', 'jonah', [project(S, 'dredge')]],
      drought: ['A drought is coming', 'The harvest will be poor, and bread will be dear or short. Food from Umbeya softens it.', 'baraka', [opt('partner', 'umbeya', 'Ask Umbeya for food', 'A deal for two years')]],
      fever: ['Fever is on its way', 'Ships report fever along the coast. With more places for the sick, fewer people die.', 'nandi', [project(S, 'ward'), opt('site', 'clinic', 'Another clinic', `about ${num(R.PLANS.clinic.cost)}`)]],
    }[x.id];
    add(x.id, x.id === 'flood' || x.left < 12 ? 72 : 60, who, title, text, opts, inMonths(x.left));
  }
  const W = S.wave?.gate ? S.wave : null,
    more = W && W.gate === 'open' ? W.left : W && W.gate === 'room' ? Math.min(W.left, A.free(S)) : 0,
    homes = A.forecast(S, more, R.wanting(S).appliances).find(r => r.name === 'homes');
  if (homes && (W || homes.short >= 5))
    add('homes', homes.short ? 58 + Math.min(20, (homes.short / people) * 100) : 25, feels(S, 'home'), W ? `${num(W.left)} families ${S.week < W.at ? 'are on their way' : 'are arriving'}` : `${many(homes.short, 'home')} short`,
      `${num(homes.need)} homes are needed${W ? ' with them' : ''}, and ${num(homes.have)} are there or being built. ${homes.short ? `${homes.units === 1 ? 'One block' : many(homes.units, 'block')} of flats would close the gap.` : 'That is enough.'}`,
      [opt('lens', 'homes', 'Look at the homes', 'Where they are full, and where to build'), ...(W ? [opt('gate', W.gate === 'room' ? 'open' : 'room', W.gate === 'room' ? 'Take in everyone' : 'Only where homes are free', W.gate === 'room' ? 'Also without a home' : 'The others move on')] : [])], W ? inMonths(W.at - S.week) : 'now');
  // The needs themselves, gathered: many groups can share one worry. The reason and the remedies are the calculated ones.
  const by = {};
  for (const g of S.groups) {
    const top = R.worst(S, g)[0];
    if (!top || top.pain <= 26) continue;
    const x = (by[top.k] ??= { n: 0, sum: 0, g, top });
    x.n += g.n;
    x.sum += g.n * top.pain;
    if (top.pain > x.top.pain) Object.assign(x, { g, top });
  }
  for (const [k, x] of Object.entries(by)) {
    if (k === 'home' && homes?.short) continue; // the shortage itself is on the list already
    const all = R.remedies(S, x.g),
      own = R.worst(S, x.g)[0].k === k ? all.filter(r => !r.no) : [];
    add('need-' + k, (15 + (x.sum / people) * 1.6) * (own.length ? 1 : 0.3), x.g.id, `${WORRY[k]}: ${num(x.n)} households`, `“${voice(x.g, x.top, F.who(S, x.g.id))}” ${reason(x.top.parts[0], x.g)}`, [
      ...own.slice(0, 3).map(r => opt('cure', `${x.g.id}:${r.id}`, r.text, r.busy ? 'Under construction' : r.gain > 0 ? `+${r.gain} for them` : 'Works slowly')),
      opt('who', x.g.id, `Talk to ${F.who(S, x.g.id).name}`, 'All needs and answers'),
    ]);
  }
  const idle = R.jobless(S),
    long = plan ? [] : Object.keys(R.DISTRICTS).map(d => [d, S.households.list.filter(h => longOut(h) && where(S, h) === d)]).sort((a, b) => b[1].length - a[1].length);
  // A slump that lasts: it is no longer about numbers, but about these families
  if (!plan && long[0][1].length > 3) {
    const [d, list] = long[0],
      n = long.reduce((t, x) => t + x[1].length, 0),
      worn = list.filter(h => h.worn > 25).length,
      by = {};
    for (const h of list) by[h.group] = (by[h.group] || 0) + 1;
    add('idle', 44 + Math.min(36, (n / people) * 300), Object.keys(by).sort((a, b) => by[b] - by[a])[0], `${num(list.length)} families in ${R.DISTRICTS[d]}: over half a year without work`,
      `${worn ? `It has worn ${worn === list.length ? 'all of them' : `${num(worn)} of them`} down. They drink more and fall ill more often.` : 'Their savings go first, and then their health.'} In the whole town ${num(idle)} are without work.`, [
        opt('page', 'budget#set-jobs', 'Public works jobs', `${num(S.policy.jobs || 0)} places now, ${num(S.townJobs || 0)} taken`),
        opt('page', 'budget#set-dole', 'Jobless pay', `${num(S.policy.dole)}% of the last wage now`),
        project(S, 'centre', d, `Youth and family centre, ${R.DISTRICTS[d]}`),
        opt('plan', 'industry', 'Invite a new industry', 'It decides by itself'),
        opt('lens', 'work', 'See who has work', 'Homes and workplaces'),
      ]);
  } else if (!plan && idle > people * 0.05)
    add('idle', 40 + Math.min(35, (idle / people) * 150), feels(S, 'work'), `${many(idle, 'household')} without work`, 'They live on jobless pay and savings. New firms, building work and orders from abroad give work.', [
      opt('plan', 'industry', 'Invite a new industry', 'It decides by itself'),
      opt('lens', 'work', 'See who has work', 'Homes and workplaces'),
    ]);
  if (!plan)
    for (const f of S.firms.filter(f => S.lots.find(l => l.id === f.lot)?.on && (f.mood ?? MOOD.start) < MOOD.warn))
      add('firm-' + f.k, f.mood < MOOD.shrink ? 74 : 42, feels(S, 'work'), `${R.FIRMS[f.k].name}: ${f.mood < MOOD.shrink ? 'it thinks of closing' : 'it sends people home'}`, 'The firm sees no good future here. Its building shows every reason.', [opt('lot', f.lot, 'Go there', 'Reasons, and what you can do')]);
  // Nobody is out of work here, and the reports say so. Before the press is open the card repeats them. The lens and the streets show the rest.
  if (plan) {
    const [k, part] = Object.keys(S.still || {}).map(k => [k, idling(S, k)]).sort((a, b) => b[1] - a[1])[0] || ['', 0],
      firms = Object.values(S.last || {}).filter(l => l.goal > 0),
      told = firms.length ? Math.floor((firms.reduce((t, l) => t + Math.min(1, l.said / l.goal), 0) / firms.length) * 100) : 0, // what the managers claim
      name = R.FIRMS[k]?.name || { mill: 'Cloth mill', kiln: 'Brickworks', port: S.local?.sea === false ? 'Carters’ yard' : 'Harbour', build: 'Building yard', farm: 'Farm', shop: 'Shops', service: 'Canteens and laundries' }[k] || k,
      look = [opt('lens', 'work', 'See who is at work', 'Homes and workplaces'), opt('page', 'budget#targets', 'Firms and people', 'Machines, targets, moves')];
    if (part > 0.15 && S.reforms.press) add('still', 30 + part * 40, feels(S, 'work'), `${name}: paid, with nothing to do`, `For about ${Math.round(part * 100)}% of the time the people there stand around. ${reason({ why: 'standstill', v: { k, by: S.still[k][1], part: Math.round(part * 100) } }).split('. ').slice(1).join('. ')}`, look);
    else if (part > 0.15 && told >= 75) add('still', 14, 'yara', told === 100 ? 'All plans are met' : `The plan is met by ${told}%`, `${told === 100 ? 'Every firm reports that it has reached its target' : 'So the firms report'}, and everybody has a job.`, look);
  }
  if (plan)
    for (const [g, name] of [['food', 'food'], ['cloth', 'cloth']])
      if ((S.queue?.[g] || 0) > 0.1) {
        const thin = S.goods[g] > 20 && shopsLack(S); // then the goods are there, and nobody hands them out
        add('queue-' + g, 35 + S.queue[g] * 70, 'ines', `Queues for ${name}`, thin ? `${num(S.goods[g])} lie in store, but the shops have too few people to hand them out: ${many(hands({ groups: S.groups, shift: { ...S.shift } }).shop, 'household')}, and they need about ${num(thin + hands({ groups: S.groups, shift: { ...S.shift } }).shop)}.` : `About ${Math.round(S.queue[g] * 100)}% of what people want to buy is not there.`, [
          ...(thin ? [opt('gofirm', 'shop', 'Send people to the shops', `${num(thin)} more are needed`)] : []),
          opt('page', 'budget#shelf-' + g, 'See what stands in the way', 'Reasons, largest first'), opt('lens', 'goods', 'Follow it through the town', 'Stores, carts and shops')]);
      }
  if (plan && S.fx < 2000) add('fx', 50, 'jonah', 'Foreign money runs out', `Only ${num(S.fx)} are left to pay for grain, coal and machines from abroad.`, [opt('tosell', '', 'Sell goods abroad'), opt('loan', '1', 'Borrow abroad', 'With conditions')]);
  if (plan)
    for (const k in S.wear || {})
      if (S.jam[k] || S.wear[k] < 50) {
        const l = S.lots.find(l => l.on && l.kind === k) || S.lots.find(l => l.id === S.firms.find(f => f.k === k)?.lot);
        if (l) add('wear-' + k, S.jam[k] ? 70 : 44, feels(S, 'work'), S.jam[k] ? 'Machines stand still' : 'Machines are worn out', 'Old machines make less and break down.', [opt('page', 'budget#firm-' + k, 'Repair or replace them'), opt('lot', l.id, 'Go there')]);
      }
  const watts = R.wanting(S).appliances + factoryWatts(S),
    grid = gridShare(S, R.wanting(S).appliances);
  const dim = coalShort(S, R.wanting(S).appliances);
  if (dim || (S.pits > 0 && S.power)) {
    const weeks = Math.floor(S.goods.coal / Math.max(1, coalNeed(S))),
      plant = S.lots.find(l => l.kind === 'station' && l.on),
      seller = R.sellers(S, 'coal').find(k => !S.deals.some(d => d.who === k));
    add('coal', dim ? 58 : 36, 'davi', dim ? 'Coal runs short' : 'No coal is loaded abroad', `The store lasts for ${weeks < 1 ? 'less than one week' : many(weeks, 'week')}.${S.pits > 0 ? ` The miners stay out for ${many(S.pits, 'more week')}, and your standing order waits.` : ''}${S.quarantine ? ' The harbour is closed, so no ship can land.' : ''}`, [
      opt('toopen', 'coal', 'Buy coal now', 'It arrives in a month'),
      ...(S.policy.first === 1 ? [] : [opt('first', '1', 'Power for homes first', 'Factories get the rest')]),
      ...(plant ? [opt('lot', plant.id, 'Go to the power station', 'Its store and its orders')] : []),
      ...(seller && !S.deals.some(d => d.good === 'coal') ? [opt('partner', seller, `Talk to ${R.PARTNERS[seller].name}`, 'It sells coal by deal')] : []),
    ]);
  }
  if (!dim && watts > 60 && grid < 0.8 && !S.projects.some(p => ['power', 'turbines'].includes(p.plan)))
    add('power', 30 + (1 - grid) * 14, feels(S, 'more'), S.power ? 'Too little electric power' : 'No electric power', `Homes and factories ask for ${num(watts)} units and get ${Math.round(grid * 100)}% of them.`, [opt('lens', 'power', 'Look at the power', 'Who asks for it, and who gets it'), ...(S.turbines < TURBINES ? [project(S, growth(S))] : S.policy.first !== 1 ? [opt('first', '1', 'Power for homes first', 'Factories get the rest')] : [])]);
  for (const d of S.deals.filter(d => d.left <= 3))
    add('deal-' + d.who, 38, 'jonah', `${R.PARTNERS[d.who].name}: the deal ends`, `${num(d.size)} ${R.GOODS[d.good]} a month came with it.`, [opt('partner', d.who, `Talk to ${R.PARTNERS[d.who].name}`, 'Look at the terms')], d.left < 1 ? 'now' : `in ${many(d.left, 'month')}`);
  if (!plan && !S.bank.bust && K.strain(S) > 0.45) add('bank', 52, 'ines', 'The bank has lent too much', 'One scare could bring it down. Tightening too fast can do the same.', [opt('page', 'budget#bank', 'Look at the bank', 'Loans, land and reserves')]);
  if (left <= 48 && left > 0) {
    const v = R.votes(S);
    add('vote', v < 55 ? 66 : 30, S.groups.slice().sort((a, b) => a.trust - b.trust)[0].id, plan ? 'The congress meets soon' : 'The vote is near', `Today ${v}% would choose you, and you need 50%.`, [opt('page', 'rival', 'Your rival and your voters'), opt('lens', 'mood', 'See the mood', 'Street by street')], inMonths(left));
  }
  return list.sort((a, b) => b.rank - a.rank);
}
