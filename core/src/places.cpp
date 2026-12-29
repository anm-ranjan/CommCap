#include "places.hpp"
#include "kin.hpp"
#include "needs.hpp"
#include "planning.hpp"
#include "profile.hpp"
#include "works.hpp"
#include <algorithm>
#include <map>

namespace commcap {
namespace {
constexpr int COTTAGE = 5, FLATS = 30, CAMP = 40;
constexpr int MOVES = 4;          // families who move closer to their work in a month
constexpr double WORTH = 6;       // minutes a move has to save on each way
const char *const DISTRICTS[] = {"harbour", "old", "quarry"};
using Members = std::vector<Household *>;

bool campHere(const State &s, const std::string &d) { const auto c = s.facts.camp.find(d); return c != s.facts.camp.end() && c->second > 0; }
int beds(const Lot &l) { return !l.on ? 0 : l.kind == "cottage" ? COTTAGE : l.kind == "flats" ? FLATS * (1 + l.floors()) : 0; }
int ground(const State &s, const std::string &d) { for (const auto &l : s.lots) if (l.kind == "park" && l.d == d) return l.id; return -1; }
/** The trade a household learned */
std::string trade(const Household &h) {
  const Profile &p = *h.kind;
  return h.group == "nandi" ? "clinic" : h.group == "rosa" ? "school" : p.is("pension") ? "" : p.work;
}
const Firm *firmOf(const State &s, const std::string &k) { for (const auto &f : s.firms) if (f.k == k) return &f; return nullptr; }

/** The buildings where a kind of work is done */
std::vector<int> buildings(const State &s, const std::string &work) {
  std::vector<int> out;
  if (work.empty()) return out;
  if (const Firm *f = firmOf(s, work)) { if (s.lot(f->lot)->on) out.push_back(f->lot); return out; }
  if (work == "build") { // sites. Between them, builders repair things all over town.
    for (const auto &p : s.projects) if (p.lot >= 0 && !p.wait) out.push_back(p.lot);
    for (const auto &l : s.lots) if (l.rise.value_or(0) && l.kind == "cottage") out.push_back(l.id);
    std::sort(out.begin(), out.end());
    out.erase(std::unique(out.begin(), out.end()), out.end());
    return out;
  }
  for (const auto &l : s.lots) if (l.on && (l.kind == (work == "service" ? "shop" : work == "port" ? "harbour" : work == "owner" ? "mill" : work) || (work == "school" && l.kind == "vocational"))) out.push_back(l.id);
  return out;
}
double toWork(const State &s, int home, int at) { return home < 0 || at < 0 ? 0 : minutes(s, home, at); }

/** What everybody does. On the communist side the player moves people between firms, whatever they learned. */
void assignWork(State &s) {
  auto &list = s.houses->list;
  if (!s.plan()) {
    std::map<std::string, int> room;
    for (const auto &f : s.firms) if (s.lot(f.lot)->on) room[f.k] = f.hands;
    Members looking;
    for (auto &h : list) {
      if (h.job != Job::Factory) { h.work = h.job == Job::Idle ? "" : h.job == Job::Service ? "service" : h.job == Job::Other ? "port" : trade(h); continue; } // helpers carry and clear away at the harbour
      const auto r = room.find(h.work);
      if (r != room.end() && r->second > 0) r->second--;
      else looking.push_back(&h);
    }
    for (Household *h : looking) {
      h->work.clear();
      double best = 0;
      for (const auto &[k, n] : room) {
        const double x = toWork(s, homeLot(s, *h), firmOf(s, k)->lot);
        if (n > 0 && (h->work.empty() || x < best)) h->work = k, best = x;
      }
      if (!h->work.empty()) room[h->work]--;
    }
    return;
  }
  std::map<std::string, int> room;
  for (const auto &c : crews(s)) room[c.first] = static_cast<int>(c.second);
  Members looking;
  std::map<std::string, Members> here;
  for (auto &h : list) {
    const std::string own = trade(h);
    if (!room.count(h.kind->work)) h.work = own; // doctors, teachers, officials and pensioners are never sent elsewhere
    else if (room.count(h.work)) here[h.work].push_back(&h);
    else looking.push_back(&h);
  }
  // Where there are too many, those who learned another trade go first
  for (auto &[k, who] : here) {
    std::stable_partition(who.begin(), who.end(), [&, k = k](const Household *h) { return trade(*h) == k; });
    for (Household *h : who) if (room[k] > 0) room[k]--; else looking.push_back(h);
  }
  // A free place in the own trade is taken first. Then whoever has the shortest way goes.
  for (Household *&h : looking) if (const auto r = room.find(trade(*h)); r != room.end() && r->second > 0) h->work = r->first, r->second--, h = nullptr;
  looking.erase(std::remove(looking.begin(), looking.end(), nullptr), looking.end());
  for (auto &[k, n] : room) {
    if (n <= 0) continue;
    const auto lots = buildings(s, k);
    const auto far = [&](const Household *h) { double best = 0; bool any = false; for (const int at : lots) if (const double x = toWork(s, homeLot(s, *h), at); !any || x < best) best = x, any = true; return best; };
    std::vector<std::pair<double, Household *>> order;
    for (Household *h : looking) order.emplace_back(far(h), h);
    std::stable_sort(order.begin(), order.end(), [](const auto &a, const auto &b) { return a.first < b.first; });
    for (const auto &o : order) {
      if (n <= 0) break;
      o.second->work = k;
      n--;
      looking.erase(std::find(looking.begin(), looking.end(), o.second));
    }
  }
  for (Household *h : looking) h->work.clear();
}
/** Which building. Crews are spread evenly, and those who live near a building go there. */
void assignBuildings(State &s) {
  std::map<std::string, Members> crew;
  for (auto &h : s.houses->list) if (h.work.empty()) h.at = -1; else crew[h.work].push_back(&h);
  for (auto &[work, who] : crew) {
    const auto lots = buildings(s, work);
    if (lots.empty()) { for (Household *h : who) h->at = -1; continue; }
    const int most = static_cast<int>((who.size() + lots.size() - 1) / lots.size());
    std::map<int, int> load;
    for (const int l : lots) load[l] = 0;
    Members looking;
    for (Household *h : who) if (const auto l = load.find(h->at); l != load.end() && l->second < most) l->second++; else looking.push_back(h);
    for (Household *h : looking) {
      int best = -1;
      double way = 0;
      for (const auto &[l, n] : load) if (const double x = toWork(s, homeLot(s, *h), l); n < most && (best < 0 || x < way)) best = l, way = x;
      h->at = best;
      load[best]++;
    }
  }
}

/** Free places in every home that stands */
class Housing {
public:
  explicit Housing(State &state) : s(state) {
    for (const auto &l : s.lots) if (const int n = beds(l)) lots[l.id] = {2 * n, l.d, 0};
    for (const char *d : DISTRICTS) if (campHere(s, d)) camps[d] = CAMP;
    for (auto &h : s.houses->list) {
      if (h.with) continue; // it needs no home of its own
      if (const auto l = lots.find(h.home); l != lots.end() && l->second.free >= size(h)) l->second.free -= size(h), l->second.old += h.care > 0;
      else h.home = -1;
      if (h.camp.empty()) continue;
      if (const auto c = camps.find(h.camp); h.home < 0 && c != camps.end() && c->second > 0) c->second--;
      else h.camp.clear();
    }
  }
  /** The best free home. Near the work, or in the own part of town for those without a way to work. */
  std::pair<int, double> best(const Household &h) const {
    const std::string mine = h.kind->home;
    std::vector<int> aims;
    if (h.at >= 0) aims.push_back(h.at);
    else if (!h.work.empty()) aims = buildings(s, h.work);
    int found = -1;
    double least = 0;
    for (const auto &[id, l] : lots) {
      if (l.free < size(h)) continue;
      double x = 0;
      for (size_t i = 0; i < aims.size(); i++) x = i ? std::min(x, minutes(s, id, aims[i])) : minutes(s, id, aims[i]);
      if (l.d != mine) x += aims.empty() ? 60 : 5; // friends and family live here
      if (found < 0 || x < least) found = id, least = x;
    }
    return {found, least};
  }
  double cost(const Household &h) const { return minutes(s, h.home, h.at) + (lots.at(h.home).d != h.kind->home ? 5 : 0); }
  void take(Household &h, int lot) {
    if (h.home >= 0) lots.at(h.home).free += size(h);
    if (!h.camp.empty()) camps.at(h.camp)++, h.camp.clear();
    h.home = lot;
    lots.at(lot).free -= size(h);
    lots.at(lot).old += h.care > 0;
  }
  /** Residents live together, and in the Old Town if there is room */
  bool room(Household &h) {
    int found = -1, most = 0;
    for (const auto &[id, l] : lots) if (const int x = 1 + l.old * 4 + (l.d == h.kind->home) * 2 + (s.lot(id)->kind == "flats"); l.free >= size(h) && x > most) found = id, most = x;
    if (found >= 0) take(h, found);
    return found >= 0;
  }
  /** Tents are better than nothing */
  void shelter(Household &h) {
    const std::string mine = h.kind->home;
    for (const std::string &d : {mine, std::string("harbour"), std::string("old"), std::string("quarry")})
      if (const auto c = camps.find(d); c != camps.end() && c->second > 0) { h.camp = d; c->second--; return; }
  }
  int free() const { int n = 0; for (const auto &l : lots) n += l.second.free / 2; return n; }
  int tents() const { int n = 0; for (const auto &c : camps) n += c.second; return n; }

private:
  static int size(const Household &h) { return h.care ? 1 : 2; }
  struct Room { int free; std::string d; int old; }; // free: in halves of a home. old: residents who live here
  State &s;
  std::map<int, Room> lots;
  std::map<std::string, int> camps;
};
void assignHomes(State &s, bool moving) {
  Housing homes(s);
  auto &list = s.houses->list;
  // Whoever has waited longest chooses first
  for (auto &h : list) {
    if (h.home >= 0) continue;
    if (h.care && homes.room(h)) continue;
    h.care = 0; // no room in the whole town
    if (homes.free() > 0 && !h.barred) homes.take(h, homes.best(h).first);
    else if (h.camp.empty()) homes.shelter(h);
  }
  if (!moving || s.week % 4 || homes.free() <= 0) return;
  std::vector<std::pair<double, Household *>> far;
  for (auto &h : list) if (h.home >= 0 && h.at >= 0 && h.work != "build") if (const double x = homes.cost(h); x > WORTH) far.emplace_back(x, &h);
  std::stable_sort(far.begin(), far.end(), [](const auto &a, const auto &b) { return a.first > b.first; });
  int moves = 0;
  for (const auto &[now, h] : far) {
    if (moves >= MOVES || homes.free() <= 0) break;
    const auto [lot, then] = homes.best(*h);
    if (now - then < WORTH) continue;
    homes.take(*h, lot);
    moves++;
  }
}
} // namespace

std::vector<std::pair<std::string, double>> crews(const State &s) {
  if (!s.plan()) return {};
  auto shift = s.facts.shift; // counting may tidy up the shifts, and that must not change the game
  auto out = hands(s, shift);
  out.erase(std::remove_if(out.begin(), out.end(), [](const auto &x) { return x.second <= 0; }), out.end());
  for (const auto &x : shift) if (std::none_of(out.begin(), out.end(), [&](const auto &o) { return o.first == x.first; })) out.emplace_back(x.first, 0);
  return out;
}
int homeLot(const State &s, const Household &h) { return h.home >= 0 ? h.home : h.camp.empty() ? -1 : ground(s, h.camp); }
std::optional<double> commute(const State &s, const Household &h) {
  const int home = homeLot(s, h);
  return home < 0 || h.at < 0 || !s.map ? std::nullopt : std::optional<double>(minutes(s, home, h.at));
}
void findPlaces(State &s) {
  if (!s.houses || !s.map) return;
  assignWork(s);
  assignBuildings(s);
  kin(s);
  assignHomes(s, true);
  if (!moveAlong(s)) assignHomes(s, false);
}
void findHomes(State &s) {
  if (!s.houses || !s.map) return;
  kin(s);
  assignHomes(s, false);
  if (!moveAlong(s)) assignHomes(s, false);
}
std::vector<std::string> misplaced(const State &s) {
  std::vector<std::string> out;
  if (!s.houses || !s.map) return out;
  std::map<int, int> living;
  std::map<std::string, int> tents, crew;
  int none = 0, alone = 0; // alone: no owner lets to them, but tents stand open to everybody
  const auto who = [](const Household &h) { return "household " + std::to_string(h.id) + " (" + h.group + ") "; };
  for (const auto &h : s.houses->list) {
    if (h.home >= 0) living[h.home] += floorInt(2 * space(h));
    if (h.home >= 0 && !h.camp.empty()) out.push_back(who(h) + "has two homes");
    if (!h.camp.empty()) tents[h.camp]++;
    if (h.home < 0 && h.camp.empty()) h.barred ? alone++ : none++;
    if (!h.work.empty()) crew[h.work]++;
    const auto lots = buildings(s, h.work);
    if (h.at >= 0 ? std::find(lots.begin(), lots.end(), h.at) == lots.end() : !lots.empty()) out.push_back(who(h) + "has no place at " + h.work);
  }
  int empty = 0, spare = 0;
  for (const auto &l : s.lots) { empty += std::max(0, 2 * beds(l) - living[l.id]) / 2; if (living[l.id] > 2 * beds(l)) out.push_back("lot " + std::to_string(l.id) + " is too full"); }
  for (const std::string d : DISTRICTS) { const int most = campHere(s, d) ? CAMP : 0; spare += std::max(0, most - tents[d]); if (tents[d] > most) out.push_back("too many tents in " + d); }
  if (alone && spare) out.push_back(std::to_string(alone) + " evicted households have no tent, and " + std::to_string(spare) + " are free");
  if (none && empty + spare) out.push_back(std::to_string(none) + " households have no home, and " + std::to_string(empty + spare) + " places are free");
  for (const auto &c : crews(s)) if (crew[c.first] != c.second) out.push_back(c.first + " has " + std::to_string(crew[c.first]) + " people instead of " + whole(c.second));
  if (!s.plan()) for (const auto &f : s.firms) if (crew[f.k] > f.hands) out.push_back(f.k + " has more people than places");
  return out;
}
} // namespace commcap
