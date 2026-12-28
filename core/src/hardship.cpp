#include "hardship.hpp"
#include "who.hpp"
#include "people.hpp"
#include "works.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr double PATIENCE = 8, FULL = 24; // weeks before it begins to tell on anybody, and weeks until it does so with full force
constexpr double RISE = 1.4, HEAL = 0.45; // points a week, without any cushion and in work
constexpr double DOLE = 0.35, SAVED = 0.3, HOMELESS = 0.5, DEBT = 0.3; // how much each of them slows the fall or speeds it up
constexpr double DOCTORS = 0.4, SERVES = 230; // the part of healing that needs doctors, and the households one clinic can treat
constexpr double SHOWS = 10, EACH = 0.75, WORST = 40; // from here on wear shows, what each point costs, and the most it can cost
constexpr double SHUNNED = 0.85, WORN_OUT = 40; // the most often somebody is passed over, and the wear at which that is reached
constexpr double RESERVE = 420, DEEP = 96; // crowns: ten weeks of living, and a debt that costs a family its home

/** Jobless pay, savings and a home slow the fall. Debts speed it up. */
double weight(const State &s, const Household &h) {
  const double pay = std::clamp(s.facts.rule("dole") / 80 * s.facts.part, 0.0, 1.0);
  return (1 - DOLE * pay) * (1 - SAVED * std::min(1.0, h.savings / RESERVE)) * (h.home < 0 ? 1 + HOMELESS : 1) * (1 + DEBT * std::min(1.0, h.owes / DEEP));
}
/** Doctors with time for these people help them out of it, and slow the fall. 1 when there are just enough of them. */
double care(const State &s) { return 1 - DOCTORS + DOCTORS * std::min(1.5, count(s, "clinic") * SERVES / std::max(1, population(s))); }
} // namespace

double drinking(const Household &h) { return std::clamp((h.worn - SHOWS) * EACH, 0.0, WORST); }
bool passedOver(const Household &h, double dice) { return dice < SHUNNED * std::min(1.0, h.worn / WORN_OUT); }
void hardship(State &s) {
  if (!s.houses || s.plan()) return;
  const double doctors = care(s);
  for (auto &h : s.houses->list) {
    if (h.job != Job::Idle) {
      h.weeks = 0;
      h.worn = fine(std::max(0.0, h.worn - HEAL * doctors));
      continue;
    }
    h.weeks++;
    const double force = std::clamp((h.weeks - PATIENCE) / FULL, 0.0, 1.0);
    h.worn = fine(std::min(100.0, h.worn + RISE * force * weight(s, h) / doctors * (1 - h.worn / 100))); // the lower somebody has fallen, the less is left to lose
  }
}
} // namespace commcap
