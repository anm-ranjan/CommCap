#include "kin.hpp"
#include "ledger.hpp"
#include "planning.hpp"
#include "profile.hpp"
#include "retire.hpp"
#include "site.hpp"
#include "who.hpp"
#include "works.hpp"
#include <algorithm>
#include <map>

namespace commcap {
namespace {
constexpr double FIRST = 3, SPREAD = 8;      // weeks of unpaid rent before the first pensioners give up, and the weeks over which the others follow
constexpr double LONGEST = 12;               // weeks of unpaid rent until an owner takes the home back. Pensioners get up to seven more.
constexpr double CHILD = 60, SPARE = 60;     // crowns: how much less room each child leaves, and what a family needs in hand
constexpr double DEEP = 4;                   // weeks of rent the family owes before the pensioner has to go
constexpr double AGAIN = 8, LEFT = 3;        // weeks of rent saved, and crowns a week to spare, before a pensioner tries a home of their own again
constexpr double LASTS = 96;                 // weeks over which savings may be used up for it
constexpr double POCKET = 4;                 // crowns a week a resident has to keep
constexpr double STAFF = 9, ROOM = 4;        // crowns a week for each place, taken or not, and the rent for each resident's room, capitalist side only
constexpr int MOVES = 2;                     // residents who come or go in a week without being in need
constexpr int OFTEN = 12, BARRED = 24;       // how often they think about it, and weeks until an owner lets to them after they had to go

std::map<int, Household *> byNumber(State &s) {
  std::map<int, Household *> out;
  for (auto &h : s.houses->list) out[h.id] = &h;
  return out;
}
/** Nobody taxes a pension */
double pensionOf(const State &s) { return (s.plan() ? s.facts.pay.at("tomas") : 24 * s.facts.rule("pension") / 100) * s.facts.part; }
double ownShare(const State &s) { return pensionOf(s) * s.facts.rule("oldshare") / 100; }
int placesFor(const State &s) { return floorInt(s.facts.rule("oldplaces")); }
bool canPay(const State &s, const Household &h) {
  const double rent = s.facts.rent.at(district(s, h)), pension = pensionOf(s), bread = s.facts.priceFood * (1 - s.facts.rule("bread") / 100);
  return pension + (h.savings + h.nest) / LASTS >= rent + bread + LEFT && h.savings + h.nest >= rent * AGAIN;
}
} // namespace

bool hasKin(const Household &h) { return h.kind->is("pension") && h.id % 3 != 0; }
double evictedAfter(const Household &h) { return h.kind->is("pension") ? LONGEST + (h.id * 5) % static_cast<int>(SPREAD) : LONGEST; }
double patience(const Household &h) { return FIRST + (h.id * 7) % static_cast<int>(SPREAD); }
bool moveIn(State &s, Household &h) {
  if (s.plan() || !hasKin(h) || h.guest || h.with || h.care) return false;
  Household *best = nullptr;
  double most = 0;
  for (auto &x : s.houses->list) {
    if (x.kind->is("pension") || x.kind->owner() || x.home < 0 || x.guest || x.owes > 0 || x.job == Job::Idle || x.savings < SPARE) continue;
    const double room = x.savings - CHILD * static_cast<double>(x.kids.size());
    if (!best || room > most) best = &x, most = room;
  }
  if (!best) return false;
  h.with = best->id, best->guest = h.id;
  h.home = best->home, h.camp.clear(), h.owes = 0, h.barred = 0;
  return true;
}
bool affords(const State &s) { return pensionOf(s) - ownShare(s) >= POCKET; }
int residents(const State &s) { int n = 0; if (s.houses) for (const auto &h : s.houses->list) n += h.care == 1; return n; }
bool homesFull(const State &s) { return residents(s) >= placesFor(s); }
bool roomLeft(const State &s) { return homes(s) - taken(s) >= 0.5; }
double taken(const State &s) {
  if (!s.houses) return population(s);
  double n = 0;
  for (const auto &h : s.houses->list) n += space(h);
  return n;
}
bool enterHome(State &s, Household &h) {
  if (!h.kind->is("pension") || h.care || h.guest || wealthy(s, h) || residents(s) >= placesFor(s) || !affords(s)) return false;
  h.care = 1, h.with = 0, h.home = -1, h.camp.clear(), h.owes = 0, h.barred = 0; // findPlaces() finds the room
  return true;
}
void careWeek(State &s, double part) {
  if (!s.houses) return;
  const int n = residents(s);
  if (const double x = placesFor(s) * STAFF * part; x > 0) pay(s, "state", "nandi", x, "Homes for the old");
  if (!n) return;
  if (!s.plan()) pay(s, "state", "owners", n * ROOM * part, "Homes for the old"), pay(s, "state", "shop", n * s.facts.priceFood * part, "Homes for the old");
  const double share = ownShare(s);
  collect(s, "state", [&](const Who &w) { return w.h->care == 1 ? share : 0; }, "Residents of the homes for the old");
}
namespace {
/** Who comes and who goes in the state-run homes. Changes nothing for anybody else. */
void rooms(State &s, int &free) {
  const bool plan = s.plan(), can = affords(s);
  int in = residents(s), left = 0, came = 0;
  for (auto h = s.houses->list.rbegin(); h != s.houses->list.rend(); ++h) { // whoever came to town last goes first
    if (h->care != 1) continue;
    const bool cut = (in > placesFor(s) || !can) && left < MOVES, own = !plan && free > 0 && (s.week + h->id) % OFTEN == 0 && canPay(s, *h);
    if (!cut && !own) continue;
    h->care = 0, h->home = -1, in--;
    if (cut) left++; else free--;
  }
  if (left) tell(s, "oldcut", "Residents have to leave the home for the old. " + std::string(can ? "The town pays for fewer places." : "The pension no longer covers what they have to pay there."), "bad", "tomas", 12);
  if (!can) return;
  for (auto &h : s.houses->list) if (h.home < 0 && enterHome(s, h)) came++;
  // On the communist side pensioners give up a whole flat while families wait for one
  if (plan) {
    int waiting = static_cast<int>(std::ceil(taken(s) - homes(s)));
    for (auto &h : s.houses->list) if (waiting > 0 && came < MOVES && h.home >= 0 && enterHome(s, h)) came++, waiting--;
  }
}
} // namespace
void kin(State &s) {
  if (!s.houses) return;
  privateHomes(s);
  auto all = byNumber(s);
  int sent = 0, free = floorInt(homes(s) - taken(s));
  for (auto &h : s.houses->list) {
    if (h.guest) { const auto g = all.find(h.guest); if (g == all.end() || g->second->with != h.id) h.guest = 0; }
    if (!h.with) continue;
    const auto f = all.find(h.with);
    Household *family = f == all.end() ? nullptr : f->second;
    const bool lost = !family || family->guest != h.id || family->home < 0, poor = !lost && family->owes > DEEP * rentOf(s, *family);
    const bool leaves = !lost && !poor && free > 0 && (s.week + h.id) % OFTEN == 0 && canPay(s, h);
    if (!lost && !poor && !leaves) continue;
    if (family && family->guest == h.id) family->guest = 0;
    h.with = 0, h.home = -1;
    if (poor && !enterHome(s, h)) h.barred = BARRED, sent++;
    if (leaves) free--;
  }
  rooms(s, free);
  if (sent) tell(s, "sentaway", (sent == 1 ? std::string("A pensioner") : std::to_string(sent) + " pensioners") + " had to leave the family they lived with. It cannot pay its own rent any more.", "bad", "tomas", 12);
}
bool moveAlong(State &s) {
  if (!s.houses) return true;
  bool all = true;
  auto list = byNumber(s);
  for (auto &h : s.houses->list) {
    if (!h.with) continue;
    Household &family = *list.at(h.with);
    h.home = family.home;
    if (h.home < 0) h.with = 0, family.guest = 0, all = false;
  }
  return all;
}
std::vector<std::string> misplacedKin(const State &s) {
  std::vector<std::string> out;
  std::map<int, const Household *> all;
  for (const auto &h : s.houses->list) all[h.id] = &h;
  for (const auto &h : s.houses->list) {
    const std::string who = "household " + std::to_string(h.id) + " (" + h.group + ") ";
    if ((h.with || h.guest) && s.plan()) out.push_back(who + "lives with family on the communist side");
    if (h.with && (!h.kind->is("pension") || h.guest || h.owes > 0 || h.barred)) out.push_back(who + "should not live with family");
    if (h.with) if (const auto f = all.find(h.with); f == all.end() || f->second->guest != h.id || f->second->home != h.home || h.home < 0) out.push_back(who + "does not live where its family lives");
    if (h.care && (!h.kind->is("pension") || h.with || h.guest || h.owes > 0 || h.barred || h.home < 0)) out.push_back(who + "should not live in a home for the old");
    if (h.guest) if (const auto g = all.find(h.guest); g == all.end() || g->second->with != h.id) out.push_back(who + "has a guest who is not there");
  }
  return out;
}
} // namespace commcap
