#include "wants.hpp"
#include "site.hpp"
#include "electric.hpp"
#include "deals.hpp"
#include "learning.hpp"
#include "ledger.hpp"
#include "needs.hpp"
#include "people.hpp"
#include "prices.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr double CHEST = 0.08, TEA = 22; // chests a household drinks in a week, and what the shops pay for one
double ramp(double x, double a, double b) { return clamp((x - a) / (b - a), 0, 1); }
double net(const State &s, const Who &w) { return income(s, w) * (1 - (s.plan() ? 0 : s.facts.rule("tax") / 100)); }
/** The standard of living people are heading for */
double goal(const State &s, const Who &g) {
  const Profile &p = *g.p;
  return 0.3 * clamp(net(s, g) / 40, 0, 1.3) + 0.35 * basic(s) + 0.6 * clamp(s.learn.adults.high / population(s), 0, 0.3) +
         0.15 * clamp(g.money / g.n / 300, 0, 1) + ((s.plan() ? 0.018 : 0.025) * s.week) / YEAR + p.born;
}
bool works(const State &s, const char *k) {
  for (const auto &f : s.firms) if (f.k == k && f.hands > 0) return true;
  return false;
}
double teaPrice(const State &s, const Wishes &all) {
  const Deal *d = nullptr; // the first tea deal with a partner whose harbour is open
  for (const auto &x : s.eco.deals) {
    const auto shut = s.eco.shut.find(x.who);
    if (x.good == "tea" && (shut == s.eco.shut.end() || shut->second == 0)) { d = &x; break; }
  }
  const double need = std::max(1.0, all[Tea] * CHEST * 4), cover = d ? std::min(1.0, d->size / need) : 0, paid = d ? d->price * (d->offer == "premium" ? 1.25 : 1) : 0;
  return (cover * paid + (1 - cover) * TEA * s.eco.heat.at("tea")) * (s.plan() ? 1 : markup(s));
}
/** Your tariff makes foreign goods dearer, and a factory at home softens that */
double goodsPrice(const State &s, Want k) {
  if (s.plan()) return 1.3;
  const double sea = 0.85 * (1 + s.facts.rule("tarGoods") / 100);
  return works(s, k == Cars ? "engines" : "appliances") ? std::min(sea, 0.5 * sea + 0.49) : sea;
}
/** Crowns a household can spend each week on more than it needs */
double spareCash(const State &s, const Who &g, const Offer &o) {
  const double earns = income(s, g), idle = o.plan ? 0 : g.out / g.n, has = earns * (1 - (o.plan ? 0 : o.tax / 100)), rent = g.p->owner() ? 0 : o.plan ? o.rent : g.h ? (g.h->with || g.h->care ? 0 : rentOf(s, *g.h)) : s.facts.rent.at(g.d),
               food = (o.food * g.eats * (1 - (o.plan ? 0 : o.bread / 100))) / g.n;
  return std::max(0.0, has * (1 - idle) + ((earns * o.dole) / 100) * idle - rent - food - o.cloth - 4.5) * 0.6 +
         std::max(0.0, g.money / g.n - 60) * 0.025;
}
} // namespace

const std::array<WantRow, WANTS> LADDER = {{
    {"tea", "", "notea", "deartea", 0.64, 0.8, 0.35, 0},
    {"appliances", "nopower", "nowares", "dearwares", 0.76, 1, 0.4, 2.6},
    {"cars", "nostreets", "nowares", "dearwares", 1, 1.3, 0.4, 4.4},
}};
double standing(const State &s, const Who &g) {
  if (g.h) return g.h->level;
  const auto i = s.facts.standing.find(g.p->id);
  return i == s.facts.standing.end() ? goal(s, g) : i->second;
}
double markup(const State &s) { return 1 + std::max(0.0, s.eco.mono - 0.2) * 0.43; }

Wishes wishes(const State &s, const Who &g) {
  const double x = standing(s, g);
  Wishes o{};
  for (int k = 0; k < WANTS; k++) o[k] = ramp(x, LADDER[k].from, LADDER[k].to);
  if (s.facts.tram) o[Cars] *= 0.75; // where the tram runs, fewer need a car
  return o;
}
Wishes wanting(const State &s) {
  Wishes o{};
  for (const auto &g : everybody(s)) {
    const Wishes w = wishes(s, g);
    for (int k = 0; k < WANTS; k++) o[k] += w[k] * g.n;
  }
  return o;
}
Offer offer(const State &s, const Wishes &all, const Wishes &now) {
  const Facts &f = s.facts;
  const bool plan = s.plan();
  const double ware = plan ? (f.rule("wares") / 100) * f.ware : 1, shipped = std::min(1.0, (f.rule("treats") / 25) * f.ship);
  Offer o;
  o.plan = plan;
  o.price = {CHEST * teaPrice(s, now), LADDER[Appliances].cost * goodsPrice(s, Appliances), LADDER[Cars].cost * goodsPrice(s, Cars)};
  o.got = {plan ? std::min(1.0, shipped + f.leaf) : f.quarantine ? 0.5 : 1, std::min(1.0, ware + (plan ? f.own : 0)), ware};
  o.can = {1, gridShare(s, all[Appliances]), (f.paved ? 1 : 0.3) * clamp(f.roads / 60, 0.3, 1)};
  o.tax = f.rule("tax"), o.dole = f.rule("dole"), o.bread = f.rule("bread"), o.rent = f.rule("rentPrice");
  o.food = plan ? f.rule("foodPrice") : f.priceFood, o.cloth = (plan ? f.rule("clothPrice") : f.priceCloth) * 0.9;
  return o;
}
std::array<Supply, WANTS> supply(const State &s, const Who &g, const Offer &t) {
  const Wishes w = wishes(s, g);
  std::array<Supply, WANTS> o{};
  double cash = spareCash(s, g, t);
  for (int k = 0; k < WANTS; k++) {
    const double need = w[k] * t.price[k], pays = need > 0 ? clamp(cash / need, 0, 1) : 1;
    o[k] = {w[k], pays, t.got[k], t.can[k], std::min({pays, t.got[k], t.can[k]}), t.price[k]};
    cash = std::max(0.0, cash - need * o[k].has);
  }
  return o;
}
double weight(const State &s, const Who &g) {
  const Wishes w = wishes(s, g);
  double t = 0;
  for (int k = 0; k < WANTS; k++) t += LADDER[k].weight * w[k];
  return 1.15 * std::min(1.0, t);
}
double driving(const State &s) {
  const Wishes all = wanting(s);
  const Offer o = offer(s, all, all);
  double t = 0;
  for (const auto &g : everybody(s)) {
    const Supply c = supply(s, g, o)[Cars];
    t += g.n * c.want * c.has;
  }
  return t / population(s);
}
namespace {
using Lists = std::vector<std::array<Supply, WANTS>>;
Json row(const Wishes &w) { Json j = Json::object(); for (int k = 0; k < WANTS; k++) j[LADDER[k].name] = w[k]; return j; }
/** The communist side: the state orders these goods and sells them, for foreign money on one side and crowns on the other */
double wares(State &s, const Wishes &all) {
  Facts &f = s.facts;
  Economy &e = s.eco;
  const double n = population(s), motors = works(s, "engines") ? 0.6 : 1; // its own factories build part of what is wanted
  const double bill = (all[Appliances] * LADDER[Appliances].cost * std::max(0.0, 1 - f.own) + all[Cars] * LADDER[Cars].cost * motors) * 0.55 * (f.rule("wares") / 100);
  const double can = f.quarantine != 0 || f.broke ? 0 : clamp(*e.fx - promisedFx(s), 0, bill);
  if (bill > 0) f.ware += (can / bill - f.ware) * 0.2;
  if (bill > 0 && f.ware < 0.6) tell(s, "noware", "The ship with washing machines sailed on. It wanted foreign money, and there is not enough.", "bad", "ines", 60);
  pay(s, "state", "abroad", can, "Household goods from abroad");
  double &tea = e.goods.at("tea");
  f.leaf += (std::min(1.0, tea / std::max(4.0, all[Tea] * CHEST)) - f.leaf) * 0.15;
  const double shipped = std::min(1.0, (f.rule("treats") / 25) * f.ship), cups = std::min(tea, jsRound(all[Tea] * CHEST * (1 - shipped)));
  if (s.stores) customers(s, "tea", cups, [&](const Who &w) { return wishes(s, w)[Tea]; });
  const double chests = s.stores ? counter(s, "tea") : use(s, "tea", cups);
  if (tea > 1200) use(s, "tea", tea - 1200); // it loses its taste
  collect(s, "state", [&](const Who &g) {
    const double x = can * 2.4 * (g.n / n) + (s.stores ? cups * filled(s, *g.h, "tea") : chests) * TEA * 1.2 * (g.n / n);
    return std::min(std::max(0.0, g.money - g.n * 40), x);
  }, "Goods from abroad sold");
  // What your own factory sold at home, against what people want
  f.own += (clamp((f.sold * basePrice("appliances")) / std::max(1.0, all[Appliances] * LADDER[Appliances].cost), 0, 1) - f.own) * 0.2;
  f.sold = 0;
  return jsRound(can / 100) + chests;
}
} // namespace
double wantsWeek(State &s) {
  Facts &f = s.facts;
  Economy &e = s.eco;
  const Wishes all = wanting(s);
  const bool plan = s.plan();
  Wishes spend{}, have{};
  double &heat = e.heat.at("tea");
  heat += (1 - heat) * 0.03;
  if (s.houses) for (auto &h : s.houses->list) h.level = fine(h.level + (goal(s, whoIs(s, h)) - h.level) * 0.02);
  else for (const auto &g : s.groups) { double &x = f.standing.at(g.id); x += (goal(s, whoIs(s, g)) - x) * 0.02; }
  average(s);
  Lists list;
  const Wishes now = wanting(s);
  const auto who = everybody(s);
  const Offer here = offer(s, all, now);
  for (const auto &g : who) list.push_back(supply(s, g, here));
  // Bills in the order of the list: every household pays its own, or every group
  const auto charge = [&](const char *to, const char *why, const auto &bill) {
    double got = 0;
    if (!s.houses) { for (size_t i = 0; i < who.size(); i++) got += pay(s, who[i].p->id, to, std::min(e.money.at(who[i].p->id), bill(i)), why); return got; }
    const Household *first = s.houses->list.data();
    return collect(s, to, [&](const Who &w) { return bill(static_cast<size_t>(w.h - first)); }, why);
  };
  if (!plan && s.stores) { // tea comes over the counter of the own shop
    double t = 0;
    for (size_t i = 0; i < list.size(); i++) t += list[i][Tea].want * list[i][Tea].has;
    customers(s, "tea", jsRound(t * CHEST), [&](const Who &w) { const Supply &q = list[static_cast<size_t>(w.h - s.houses->list.data())][Tea]; return q.want * q.has; });
    counter(s, "tea");
    for (size_t i = 0; i < list.size(); i++) list[i][Tea].has *= filled(s, *who[i].h, "tea");
  }
  for (int k = 0; k < WANTS; k++) {
    const auto x = [&](size_t i) { return who[i].n * list[i][k].want * list[i][k].has; };
    for (size_t i = 0; i < list.size(); i++) have[k] += x(i);
    if (!plan) spend[k] = charge("shop", nullptr, [&](size_t i) { return x(i) * list[i][k].price; });
  }
  s.rest["life"]["have"] = row(have);
  s.rest["life"]["all"] = row(all);
  f.lamps = all[Appliances];
  // Electric power: a small fee from every household that uses it, and the coal it takes
  if (f.power != 0) {
    charge("state", "Electric power sold", [&](size_t i) { return who[i].n * list[i][Appliances].want * list[i][Appliances].has * 0.4; });
  }
  coalWeek(s);
  if (plan) return wares(s, all);
  // Tea: what a deal has brought first, and the shops order the rest themselves
  double t = 0;
  double &tea = e.goods.at("tea");
  double asked = 0;
  if (s.stores) for (const auto &x : s.stores->list) if (const auto q = x.shelves.find("tea"); q != x.shelves.end()) asked += q->second.want;
  const double chests = jsRound(have[Tea] * CHEST), lack = std::max(0.0, (s.stores ? 3 * asked : chests) - tea); // with places some tea is always on the way
  if (lack != 0) {
    make(s, "tea", lack);
    pay(s, "shop", "abroad", std::min(e.money.at("shop"), lack * TEA * heat * 0.9));
    t += lack;
  }
  if (!s.stores) use(s, "tea", chests);
  if (tea > 400) use(s, "tea", tea - 400); // it loses its taste
  t += sellHome(s, "appliances", spend[Appliances] * 0.9);
  // An engine works at home builds the motors, the rest of a car comes by ship
  const double motors = works(s, "engines") ? 0.4 : 0;
  if (motors != 0) t += sellHome(s, "engines", spend[Cars] * 0.9 * motors);
  t += sellHome(s, "cars", spend[Cars] * 0.9 * (1 - motors));
  return t;
}
} // namespace commcap
