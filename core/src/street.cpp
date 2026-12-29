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
constexpr double SHOP = 1.5;                      // how much more those who live from the shops mind theft and closed shutters
constexpr double BLAME = 100, MIND = 0.02;        // points of faith, at the most, and the pressure of worn neighbours still without work at which the blame for them reaches half its height
constexpr double PATIENT = 8;                    // weeks without work after which people expect the town to do something
constexpr double GIVES = 0.5, GUARDS = 0.5, CARES = 0.5; // of the blame that public works for everybody, full patrols and a known centre take away
constexpr int BADLY = 25;                        // wear at which a family counts as badly off in the texts

const Store *shopFor(const State &s, const Household &h) {
  if (!s.stores) return nullptr;
  const int lot = shopOf(s, h);
  for (const auto &x : s.stores->list) if (x.lot == lot) return &x;
  return nullptr;
}
/** What is above the trace, still from 0 to 1 */
double noticed(double x) { return std::max(0.0, x - TRACE) / (1 - TRACE); }
/** From 0 to 1. A few worn families hardly matter. Many of them close together matter much more, and there is a ceiling. */
double crowded(double press, double half) { const double p = press / half; return p * p / (1 + p * p); }
/** On the capitalist side shopkeepers and big owners live from the shops. On the communist side officials notice little of a street. rich: how much of it */
double minds(const State &s, const Household &h, double rich) {
  if (s.plan()) return h.kind->owner() ? rich : 1;
  return h.kind->owner() || (h.kind->is("shop") && h.job == Job::Own) ? SHOP : 1;
}
/** One closed shutter for each quarter of the shop */
int shutters(double shut) { return floorInt(shut / SHOWS + 0.5); }
} // namespace

double patrols(const State &s) { return s.houses ? s.facts.rule("patrol") / 100 * s.facts.part : 0; }
double patrolCost(const State &s) { return patrols(s) * BEAT * population(s); }
double watched(const State &s, const Household &h, const Street &x) { return patrols(s) * (SEEN + CROWD * std::min(1.0, x.press / HALF) + (h.worn > BADLY ? STOPPED : 0)); }
double unsafe(const State &s, const Household &h) { const Store *x = shopFor(s, h); return x ? noticed(x->theft) * FEAR * minds(s, h, 0.5) : 0; }
double missed(const State &s, const Household &h) { return noticed(shuttered(s, h)) * CLOSED * minds(s, h, 0.25); }
double ignored(const State &s, const Household &h, const Street &x) {
  const Store *shop = s.plan() ? nullptr : shopFor(s, h);
  return shop ? BLAME * (noticed(shop->theft) + crowded(x.lost, MIND)) / 2 * (1 - x.help) : 0;
}
double shuttered(const State &s, const Household &h) { const Store *x = shopFor(s, h); return x ? x->shut : 0; }
std::map<int, Street> neighbours(const State &s) {
  std::map<int, Street> out;
  if (!s.stores) return out;
  double waiting = 0; // everybody who has been out for long and is not in public works
  for (const auto &h : s.houses->list) waiting += h.job == Job::Idle && h.weeks > PATIENT;
  const double works = s.facts.townJobs > 0 ? s.facts.townJobs / (s.facts.townJobs + waiting) : 0, force = patrols(s);
  for (const auto &h : s.houses->list) {
    const int lot = shopOf(s, h);
    if (lot < 0) continue;
    Street &x = out[lot];
    const double steals = std::clamp((h.worn - DEEP) / SPAN, 0.0, 1.0);
    x.n++, x.worn += h.worn > BADLY, x.press += steals;
    if (h.job == Job::Idle) x.out += h.worn > BADLY, x.lost += steals; // whoever works again is no longer a reproach to the town
  }
  for (auto &x : out) x.second.press /= x.second.n, x.second.lost /= x.second.n, x.second.help = 1 - (1 - GIVES * works) * (1 - GUARDS * force) * (1 - CARES * centre(s, s.lot(x.first)->d));
  return out;
}
void streets(State &s) {
  if (!s.houses || !s.stores) return;
  const auto all = neighbours(s);
  const double force = patrols(s);
  for (auto &x : s.stores->list) {
    if (x.shelves.empty()) continue;
    const auto here = all.find(x.lot);
    const double goal = crowded(here == all.end() ? 0 : here->second.press, HALF) * (1 - DETER * force) * (1 - INDOORS * centre(s, s.lot(x.lot)->d));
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
