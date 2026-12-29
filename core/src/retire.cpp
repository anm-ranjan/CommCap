#include "retire.hpp"
#include "kin.hpp"
#include "ledger.hpp"
#include "profile.hpp"
#include "who.hpp"
#include "works.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr double KEEP = 150, PART = 0.02;   // crowns a household keeps at hand, and the part of the rest that it puts aside each week
constexpr double NEED = 60;                  // crowns at hand below which a household of working age takes its money back
constexpr double MOST = 6, OWNERS = 15;     // crowns a week at most: workers, and owners
constexpr double ENOUGH = 1500, PLENTY = 5000; // crowns after which workers and owners stop putting money aside
constexpr double SPREAD = 200;              // weeks over which a pensioner spends the money
constexpr double FEE = 40, NURSES = 11;     // crowns a week for a place in a private home, and what of it pays the staff
constexpr double TAX = 0.2;                 // on the profit, as for every firm
constexpr double AHEAD = 48, LAST = 6;      // weeks a pensioner must be able to pay before moving in, and weeks of fees left when they have to go
constexpr int MOVES = 2;                    // who moves in during a week
constexpr double STOPS = 0.07;              // chance that an owner retires, or an heir takes over. Asked six times a year.
constexpr int FEWEST = 6;                   // owners who stay at least

double pension(const State &s) { return 24 * s.facts.rule("pension") / 100 * s.facts.part; }
double extra(const State &s) { return std::max(0.0, FEE - pension(s)); }
} // namespace

double fromNest(const Household &h) { return h.nest > 0 ? std::ceil(h.nest / SPREAD) : 0; }
bool wealthy(const State &s, const Household &h) { return !s.plan() && h.kind->is("pension") && h.nest + h.savings >= extra(s) * AHEAD + FEE * LAST; }
void stopWork(State &s, Household &h) {
  if (s.plan() || h.savings <= KEEP) return;
  const double x = h.savings - KEEP;
  s.eco.money[h.group] -= x, s.eco.money["nest"] += x;
  h.savings -= x, h.nest += x;
}
void oldAgeSavings(State &s) {
  if (!s.houses || s.plan()) return;
  s.eco.money.emplace("nest", 0);
  auto &list = s.houses->list;
  std::vector<double> had;
  const auto mark = [&] { had.clear(); for (const auto &h : list) had.push_back(h.savings); };
  mark();
  collect(s, "nest", [](const Who &w) { return w.p->is("pension") || w.h->job == Job::Idle || w.h->nest >= (w.owner() ? PLENTY : ENOUGH) ? 0 : std::floor(clamp((w.money - KEEP) * PART, 0, w.owner() ? OWNERS : MOST)); });
  for (size_t i = 0; i < list.size(); i++) list[i].nest += had[i] - list[i].savings;
  mark();
  // Pensioners get some back each week. Whoever else runs out of money, mostly because of lost work, takes it before the home is lost.
  for (const auto &g : s.groups) {
    std::vector<double> back;
    double sum = 0;
    for (const Household *h : members(s, g.id)) back.push_back(std::min(h->nest, !h->kind->is("pension") ? std::max(0.0, NEED - h->savings) : h->care == 2 ? std::ceil(extra(s)) + fromNest(*h) : fromNest(*h))), sum += back.back();
    if (sum > 0) pay(s, "nest", g.id, sum, nullptr, back);
  }
  for (size_t i = 0; i < list.size(); i++) list[i].nest += had[i] - list[i].savings;
  // A private firm runs the homes: it buys food, pays nurses, and pays tax on the profit
  double n = 0;
  for (const auto &h : list) n += h.care == 2;
  if (n == 0) return;
  const double fees = collect(s, "owners", [](const Who &w) { return w.h->care == 2 ? FEE : 0; }), food = pay(s, "owners", "shop", std::min(fees, n * s.facts.priceFood)), staff = pay(s, "owners", "nandi", std::min(fees - food, n * NURSES));
  pay(s, "owners", "state", (fees - food - staff) * TAX, "Tax on profits");
}
void privateHomes(State &s) {
  if (s.plan()) return;
  int came = 0, left = 0;
  for (auto &h : s.houses->list) if (h.care == 2 && h.nest + h.savings < FEE * LAST) {
    h.care = 0, h.home = -1, left++;
    if (!moveIn(s, h)) enterHome(s, h);
  }
  for (auto &h : s.houses->list) {
    if (came >= MOVES || h.care || h.guest || !wealthy(s, h) || (h.home < 0 || h.with ? !roomLeft(s) : false)) continue;
    h.care = 2, h.with = 0, h.home = -1, h.camp.clear(), h.owes = 0, h.barred = 0, came++; // findPlaces() finds the room
  }
  if (came) tell(s, "private", "Wealthy pensioners are moving into a private home for the old. Their own homes come free.", "note", "tomas", 48);
  if (left) tell(s, "privateout", "A pensioner has used up the savings and had to leave the private home for the old.", "bad", "tomas", 24);
}
void ownersRetire(State &s, Group &old) {
  if (!s.houses || s.plan()) return;
  Group &rich = s.group("yara");
  if (next(s.houses->rng) >= STOPS) return;
  if (rich.n < profile("yara").start && s.young > 1) s.young -= 2, rich.n++, s.folk.formed++;
  else if (rich.n > FEWEST) rich.n--, old.n++;
}
} // namespace commcap
