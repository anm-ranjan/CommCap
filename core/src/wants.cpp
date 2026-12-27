#include "wants.hpp"
#include "learning.hpp"
#include "needs.hpp"
#include "people.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr double CHEST = 0.08, TEA = 22; // chests a household drinks in a week, and what the shops pay for one
constexpr double POWER = 260;            // households one power station can serve
double ramp(double x, double a, double b) { return clamp((x - a) / (b - a), 0, 1); }
double net(const State &s, const Group &g) { return income(s, g) * (1 - (s.plan() ? 0 : s.facts.rule("tax") / 100)); }
double saved(const State &s, const Group &g) { return s.eco.money.at(g.id); }
/** The standard of living a group is heading for */
double goal(const State &s, const Group &g) {
  const Profile &p = profile(g.id);
  return 0.3 * clamp(net(s, g) / 40, 0, 1.3) + 0.35 * basic(s) + 0.6 * clamp(s.learn.adults.high / population(s), 0, 0.3) +
         0.15 * clamp(saved(s, g) / g.n / 300, 0, 1) + ((s.plan() ? 0.018 : 0.025) * s.week) / YEAR + p.born;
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
double spareCash(const State &s, const Group &g) {
  const Facts &f = s.facts;
  const Profile &p = profile(g.id);
  const bool plan = s.plan();
  const double idle = plan ? 0 : static_cast<double>(g.out) / g.n, has = net(s, g), rent = p.owner() ? 0 : plan ? f.rule("rentPrice") : f.rent.at(p.home),
               food = ((plan ? f.rule("foodPrice") : f.priceFood) * eats(g) * (1 - (plan ? 0 : f.rule("bread") / 100))) / g.n,
               cloth = (plan ? f.rule("clothPrice") : f.priceCloth) * 0.9;
  return std::max(0.0, has * (1 - idle) + ((income(s, g) * f.rule("dole")) / 100) * idle - rent - food - cloth - 4.5) * 0.6 +
         std::max(0.0, saved(s, g) / g.n - 60) * 0.025;
}
} // namespace

const std::array<WantRow, WANTS> LADDER = {{
    {"tea", "", "notea", "deartea", 0.64, 0.8, 0.35, 0},
    {"appliances", "nopower", "nowares", "dearwares", 0.76, 1, 0.4, 2.6},
    {"cars", "nostreets", "nowares", "dearwares", 1, 1.3, 0.4, 4.4},
}};
double standing(const State &s, const Group &g) {
  const auto i = s.facts.standing.find(g.id);
  return i == s.facts.standing.end() ? goal(s, g) : i->second;
}
double markup(const State &s) { return 1 + std::max(0.0, s.eco.mono - 0.2) * 0.43; }

Wishes wishes(const State &s, const Group &g) {
  const double x = standing(s, g);
  Wishes o{};
  for (int k = 0; k < WANTS; k++) o[k] = ramp(x, LADDER[k].from, LADDER[k].to);
  if (s.facts.tram) o[Cars] *= 0.75; // where the tram runs, fewer need a car
  return o;
}
Wishes wanting(const State &s) {
  Wishes o{};
  for (const auto &g : s.groups) {
    const Wishes w = wishes(s, g);
    for (int k = 0; k < WANTS; k++) o[k] += w[k] * g.n;
  }
  return o;
}
std::array<Supply, WANTS> supply(const State &s, const Group &g, const Wishes &all) {
  const Facts &f = s.facts;
  const bool plan = s.plan();
  const Wishes w = wishes(s, g);
  const double ware = plan ? (f.rule("wares") / 100) * f.ware : 1, shipped = std::min(1.0, (f.rule("treats") / 25) * f.ship);
  const Wishes price = {CHEST * teaPrice(s, all), LADDER[Appliances].cost * goodsPrice(s, Appliances), LADDER[Cars].cost * goodsPrice(s, Cars)};
  const Wishes got = {plan ? std::min(1.0, shipped + f.leaf) : f.quarantine ? 0.5 : 1, std::min(1.0, ware + (plan ? f.own : 0)), ware};
  const Wishes can = {1, std::min(1.0, (f.power * POWER) / std::max(1.0, all[Appliances])), (f.paved ? 1 : 0.3) * clamp(f.roads / 60, 0.3, 1)};
  std::array<Supply, WANTS> o{};
  double cash = spareCash(s, g);
  for (int k = 0; k < WANTS; k++) {
    const double need = w[k] * price[k], pays = need > 0 ? clamp(cash / need, 0, 1) : 1;
    o[k] = {w[k], pays, got[k], can[k], std::min({pays, got[k], can[k]}), price[k]};
    cash = std::max(0.0, cash - need * o[k].has);
  }
  return o;
}
double weight(const State &s, const Group &g) {
  const Wishes w = wishes(s, g);
  double t = 0;
  for (int k = 0; k < WANTS; k++) t += LADDER[k].weight * w[k];
  return 1.15 * std::min(1.0, t);
}
double driving(const State &s) {
  const Wishes all = wanting(s);
  double t = 0;
  for (const auto &g : s.groups) {
    const Supply c = supply(s, g, all)[Cars];
    t += g.n * c.want * c.has;
  }
  return t / population(s);
}
} // namespace commcap
