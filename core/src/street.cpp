#include "street.hpp"
#include "ledger.hpp"
#include "places.hpp"
#include "who.hpp"
#include "works.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr double DEEP = 20, SPAN = 60;           // from this wear on somebody may steal, and the wear over which that grows
constexpr double HALF = 0.07;                    // pressure in a street at which theft reaches half its height
constexpr double STEAL = 0.06, CALM = 0.03;      // how fast theft follows, upwards and downwards. Neighbours stay careful for longer.
constexpr double TAKEN = 0.04;                   // of what a shop sells, at the most
constexpr double FEAR = 35;                      // points of rest, at the most
constexpr double CLOSED = 40;                     // points of cost if a shop closed altogether, which never happens
constexpr double MOST = 0.5, CLOSE = 0.03, OPEN = 0.02; // of a shop that can close, and how fast shutters move
constexpr double TRACE = 0.05;                   // of theft and of closed shutters that nobody minds yet
constexpr double SHOWS = 0.25;                   // of a shop: one of its four shutters
constexpr double DETER = 0.65, CATCH = 0.05;     // of theft that full patrols prevent, and how much faster it then falls
constexpr double SEEN = 0.8, CROWD = 1, STOPPED = 10; // points of faith: for everybody, more in a bad street, and more again for those who are stopped
constexpr double BEAT = 0.6;                     // crowns a week for each household in town
constexpr double INDOORS = 0.2;                  // of theft that a youth centre prevents: young people have somewhere to go
constexpr int BADLY = 25;                        // wear at which a family counts as badly off in the texts

const Store *shopFor(const State &s, const Household &h) {
  if (!s.stores) return nullptr;
  const int lot = shopOf(s, h);
  for (const auto &x : s.stores->list) if (x.lot == lot) return &x;
  return nullptr;
}
/** What is above the trace, still from 0 to 1 */
double noticed(double x) { return std::max(0.0, x - TRACE) / (1 - TRACE); }
/** One closed shutter for each quarter of the shop */
int shutters(double shut) { return floorInt(shut / SHOWS + 0.5); }
} // namespace

double patrols(const State &s) { return s.houses ? s.facts.rule("patrol") / 100 * s.facts.part : 0; }
double patrolCost(const State &s) { return patrols(s) * BEAT * population(s); }
double watched(const State &s, const Household &h, const Street &x) { return patrols(s) * (SEEN + CROWD * std::min(1.0, x.press / HALF) + (h.worn > BADLY ? STOPPED : 0)); }
double unsafe(const State &s, const Household &h) { const Store *x = shopFor(s, h); return x ? noticed(x->theft) * FEAR * (h.kind->owner() ? 0.5 : 1) : 0; }
double missed(const State &s, const Household &h) { return noticed(shuttered(s, h)) * CLOSED * (h.kind->owner() ? 0.25 : 1); }
double shuttered(const State &s, const Household &h) { const Store *x = shopFor(s, h); return x ? x->shut : 0; }
std::map<int, Street> neighbours(const State &s) {
  std::map<int, Street> out;
  if (!s.stores) return out;
  for (const auto &h : s.houses->list) {
    const int lot = shopOf(s, h);
    if (lot < 0) continue;
    Street &x = out[lot];
    x.n++, x.worn += h.worn > BADLY, x.press += std::clamp((h.worn - DEEP) / SPAN, 0.0, 1.0);
  }
  for (auto &x : out) x.second.press /= x.second.n;
  return out;
}
void streets(State &s) {
  if (!s.houses || !s.stores) return;
  const auto all = neighbours(s);
  const double force = patrols(s);
  for (auto &x : s.stores->list) {
    if (x.shelves.empty()) continue;
    const auto here = all.find(x.lot);
    // A few worn families hardly matter. Many of them close together matter much more, and there is a ceiling.
    const double p = here == all.end() ? 0 : here->second.press / HALF, goal = p * p / (1 + p * p) * (1 - DETER * force) * (1 - INDOORS * centre(s, s.lot(x.lot)->d));
    x.theft = fine(x.theft + (goal - x.theft) * (goal > x.theft ? STEAL : CALM + CATCH * force));
    for (const char *g : {"food", "cloth"}) {
      const auto shelf = x.shelves.find(g);
      if (shelf == x.shelves.end()) continue;
      double &part = x.taken[g];
      part = fine(part + shelf->second.want * TAKEN * x.theft);
      const double n = std::floor(part);
      part = fine(part - n);
      rob(s, x, g, n);
    }
    if (x.theft > 0.15) tell(s, "theft" + std::to_string(x.lot), "Goods disappear from the shop in " + districtName(s.lot(x.lot)->d) + ". A few people take them, and the whole street locks its doors.", "bad", {}, 72);
    if (s.plan()) continue;
    const int was = shutters(x.shut);
    x.shut = fine(x.shut + (MOST * x.theft - x.shut) * (MOST * x.theft > x.shut ? CLOSE : OPEN));
    const int now = shutters(x.shut);
    const std::string d = districtName(s.lot(x.lot)->d);
    if (now > was) tell(s, "shutter" + std::to_string(x.lot), "A shop in " + d + " has closed one of its shutters. Too much disappears, and customers stay away.", "bad", {}, 24);
    if (now < was) tell(s, "opened" + std::to_string(x.lot), "A shop in " + d + " has opened a shutter again.", "good", {}, 24);
  }
}
} // namespace commcap
