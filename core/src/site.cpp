#include "site.hpp"
#include "kin.hpp"
#include "needs.hpp"
#include "profile.hpp"
#include "roads.hpp"
#include "who.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr double SLOPE = 0.07, LEAST = 0.6, MOST = 1.5; // worth lost with each minute from the centre, and its limits
constexpr double PACE = 0.02;                           // part of the difference that rents catch up in a week
constexpr double EASY = 0.15, WEIGHT = 8;               // the part of the income that rent may take before it weighs, and how fast it weighs more
constexpr double LIGHT = 0.2, HEAVY = 1.8;              // minutes a crown is worth to the richest and the poorest
constexpr double RICH = 200, RICHER = 1000;             // crowns from where the centre begins to matter, and where it matters most
constexpr double CENTRE = 1.6;
constexpr double PATIENT = 0.4;                         // the weight of a minute for those who have to save the most
bool home(const Lot &l) { return l.kind == "cottage" || l.kind == "flats"; }
} // namespace

double toCentre(const State &s, int lot) { return minutesTo(s, lot, {1, 0}); }
double rentAt(const State &s, int lot) { const Lot &l = *s.lot(lot); return s.facts.rent.at(l.d) * l.worth.value_or(1); }
double rentOf(const State &s, const Household &h) { return h.home >= 0 && !s.plan() ? rentAt(s, h.home) : s.facts.rent.at(district(s, h)); }
void placesWorth(State &s) {
  if (!s.houses || !s.map || s.plan()) return;
  std::vector<double> far(s.lots.size()), n(s.lots.size());
  double all = 0, sum = 0;
  for (const auto &h : s.houses->list) if (h.home >= 0) n[h.home] += space(h);
  for (const auto &l : s.lots) if (home(l)) far[l.id] = toCentre(s, l.id), all += n[l.id], sum += n[l.id] * far[l.id];
  if (all == 0) return;
  double level = 0;
  std::vector<double> goal(s.lots.size());
  for (const auto &l : s.lots) if (home(l)) goal[l.id] = clamp(1 + SLOPE * (sum / all - far[l.id]), LEAST, MOST), level += goal[l.id] * n[l.id];
  level /= all; // the limits must not make the whole town dearer or cheaper
  for (auto &l : s.lots) if (home(l)) { const double now = l.worth.value_or(1); l.worth = now + (goal[l.id] / level - now) * PACE; }
}
Wish Wish::of(const State &s, const Household &h) {
  const Who w = whoIs(s, h);
  const double tax = 1 - s.facts.rule("tax") / 100, gets = std::max(5.0, h.kind->is("pension") ? 24 * s.facts.rule("pension") / 100 : income(s, w) * tax * (h.job == Job::Idle ? s.facts.rule("dole") / 100 : 1));
  const double rich = h.kind->owner() ? 1 : clamp((h.savings + h.nest - RICH) / (RICHER - RICH), 0, 1);
  const double tight = h.kind->owner() ? 0 : clamp((s.facts.rent.at(district(s, h)) / gets - EASY) * WEIGHT, LIGHT, HEAVY) * (1 - 0.8 * rich);
  return {1 - (1 - PATIENT) * std::min(1.0, tight), tight, CENTRE * rich};
}
} // namespace commcap
