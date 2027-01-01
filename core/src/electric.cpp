#include "electric.hpp"
#include "deals.hpp"
#include "ledger.hpp"
#include "prices.hpp"
#include <algorithm>
#include <cmath>

namespace commcap {
double watts(const State &s, const Firm &f) { return s.lot(f.lot)->on ? HALL_WATTS * f.size : 0; }
double millWatts(const State &s) { return (LOOM_WATTS * s.mill.level * s.mill.jobs) / 82; }
double factoryWatts(const State &s) {
  double t = millWatts(s);
  for (const auto &f : s.firms) t += watts(s, f);
  return t;
}
double capacity(const State &s) { return (s.facts.power + s.facts.turbines) * POWER; }
const char *growth(const State &s) { return s.facts.power < FULL ? "power" : "turbines"; }
namespace {
/** How many homes want power, last week's number */
double last(const State &s) { return s.facts.lamps; }
double store(const State &s) { return s.eco.goods.at("coal") / (SAVE * COAL); }
/** Coal that is in store, at sea, or comes with the next ship of a deal */
double coming(const State &s) {
  double sea = 0, deals = 0;
  for (const auto &o : s.eco.orders) if (o.g == "coal") sea += o.n;
  if (s.facts.pits == 0)
    for (const auto &d : s.eco.deals) if (d.good == "coal") if (const auto x = s.eco.shut.find(d.who); x == s.eco.shut.end() || x->second == 0) deals += d.size;
  return s.eco.goods.at("coal") + sea + deals;
}
} // namespace

double output(const State &s) { return std::min(capacity(s), store(s)); }
double coalNeed(const State &s) { return COAL * std::min(capacity(s), last(s) + factoryWatts(s)); }
bool coalShort(const State &s, double homes) { return s.facts.power > 0 && store(s) < std::min(capacity(s), homes + factoryWatts(s)); }
double gridShare(const State &s, double homes) {
  const double has = output(s), works = factoryWatts(s), first = s.facts.rule("first");
  if (first == 1) return std::min(1.0, has / std::max(1.0, homes));
  if (first == 2) return std::min(1.0, std::max(0.0, has - works) / std::max(1.0, homes));
  return std::min(1.0, has / std::max(1.0, homes + works));
}
double workShare(const State &s) {
  const double has = output(s), works = factoryWatts(s), homes = last(s), first = s.facts.rule("first");
  if (first == 1) return std::min(1.0, std::max(0.0, has - homes) / std::max(1.0, works));
  if (first == 2) return std::min(1.0, has / std::max(1.0, works));
  return std::min(1.0, has / std::max(1.0, homes + works));
}
double powered(const State &s) { return 0.85 + 0.3 * workShare(s); }
std::string smokeAt(const State &s) {
  for (const auto &l : s.lots) if (l.kind == "station") return l.d;
  return "harbour";
}
double smoke(const State &s) { return std::min(14 + 2 * s.facts.turbines, 0.15 * COAL * std::min(output(s), last(s) + factoryWatts(s))); }

void coalWeek(State &s) {
  Facts &f = s.facts;
  Economy &e = s.eco;
  double &heat = e.heat.at("coal");
  if (f.pits > 0) {
    heat = std::max(heat, STRIKE);
    if (--f.pits == 0) say(s, "The miners abroad are back at work. Coal is for sale again at a fair price soon.", "good");
  } else if (heat > 1) heat += (1 - heat) * CALM;
  if (f.power == 0) return;
  const double asks = last(s) + factoryWatts(s), need = coalNeed(s), keep = f.rule("coal");
  if (e.goods.at("coal") < SAVE * need * 0.9) tell(s, "nocoal", "The power station is short of coal and saves it. Lamps are dim, and machines run slowly.", "bad", "davi", 24);
  use(s, "coal", jsRound(COAL * std::min(output(s), asks)), "station");
  if (keep == 0 || f.pits > 0) return;
  double n = std::min(std::ceil(need * (keep + SEA) - coming(s)), std::ceil(need * 6));
  if (n < std::max(1.0, need * 0.5)) return;
  // Foreign money for signed deals stays untouched, except for the coal that keeps the lights on: a few weeks of it cost little, and dim machines cost much more
  const double each = openPrice(s, "coal", n), bare = std::max(0.0, std::ceil(need * (SAVE + SEA + 1) - coming(s)));
  const double has = std::min(e.money.at("state") + 8000, s.plan() ? std::max(*e.fx - promisedFx(s), std::min(*e.fx, bare * each)) : 1e9);
  if (n * each > has) {
    n = std::floor(std::max(0.0, has) / each);
    if (n < bare) tell(s, "coalbill", s.plan() ? "There is too little foreign money for coal. The store of the power station shrinks." : "The town cannot pay for coal. The store of the power station shrinks.", "bad", "jonah", 24);
    if (n < 1) return;
  }
  pay(s, "state", "abroad", n * each, "Coal for electric power");
  bought(s, "coal", n);
  e.orders.push_back({"coal", static_cast<int>(n), s.week + static_cast<int>(SEA)});
}
} // namespace commcap
