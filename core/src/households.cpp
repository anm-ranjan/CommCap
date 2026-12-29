#include "households.hpp"
#include "retire.hpp"
#include "hardship.hpp"
#include "kin.hpp"
#include "who.hpp"
#include "wants.hpp"
#include "places.hpp"
#include "profile.hpp"
#include "state.hpp"
#include <algorithm>
#include <map>
#include <numeric>

namespace commcap {
namespace {
const std::array<const char *, JOBS> JOB_NAMES = {"own", "idle", "factory", "service", "other"};
using Members = std::vector<Household *>;

int pick(State &s, size_t n) { return floorInt(next(s.houses->rng) * static_cast<double>(n)); }
Members of(State &s, const std::string &group) {
  Members out;
  const Profile *kind = &profile(group);
  out.reserve(80);
  for (auto &h : s.houses->list) if (h.kind == kind) out.push_back(&h);
  return out;
}
/** How many of a group are in each kind of work. The town counts jobs at different times of the week, so the parts are kept within the whole. */
std::array<int, JOBS> work(const Group &g) {
  const int moved = std::clamp(g.moved, 0, g.n), idle = std::clamp(g.out, 0, g.n - moved), factory = std::clamp(g.firm.value_or(0), 0, moved), service = std::clamp(g.serv.value_or(0), 0, moved - factory);
  return {g.n - moved - idle, idle, factory, service, moved - factory - service};
}
int target(const State &s, School k) {
  const Schooling &a = s.learn.adults;
  return std::clamp(roundInt(k == Basic ? a.basic : k == Trade ? a.trade : a.high), 0, population(s));
}

/** What somebody leaves behind goes to one family of the same trade */
void heir(State &s, const std::string &group, Household &from, const std::vector<int> &gone) {
  Members list;
  for (Household *h : of(s, group)) if (std::find(gone.begin(), gone.end(), h->id) == gone.end()) list.push_back(h);
  if (from.nest > 0) { // money for old age goes to any family in town, which can spend it
    Members any;
    for (auto &h : s.houses->list) if (&h != &from && !h.kind->is("pension") && std::find(gone.begin(), gone.end(), h.id) == gone.end()) any.push_back(&h);
    if (!any.empty()) {
      Household &h = *any[pick(s, any.size())];
      s.eco.money.at("nest") -= from.nest, s.eco.money.at(h.group) += from.nest;
      h.savings += from.nest, from.nest = 0;
    }
  }
  if (list.empty()) return;
  list[pick(s, list.size())]->savings += from.savings;
  from.savings = 0;
}
/** Families come and go. A pensioner household is somebody who has just stopped working, when there is one. */
void settle(State &s) {
  Households &all = *s.houses;
  std::map<std::string, int> more; // above zero: households that are missing
  for (const auto &g : s.groups) more[g.id] = g.n;
  for (const auto &h : all.list) more[h.group]--;
  std::vector<int> gone;
  for (const auto &g : s.groups) {
    for (; more[g.id] < 0; more[g.id]++) {
      // Whoever has decided to go, then those without work, and of a few the one with the fewest children
      std::vector<Household *> list, idle;
      for (Household *h : of(s, g.id)) if (!h->speaks && std::find(gone.begin(), gone.end(), h->id) == gone.end()) (list.push_back(h), h->job == Job::Idle ? idle.push_back(h) : void());
      Household *who = nullptr;
      for (Household *h : list) if (h->leaves) who = h;
      const bool retires = !s.plan() && more["tomas"] > 0 && g.id != "tomas" && !who;
      if (who) list = {who};
      else if (retires) {} // whoever has saved for long is likely to be old
      else if (!idle.empty()) list = idle;
      if (list.empty()) break;
      who = nullptr;
      for (int i = 0; i < 5; i++) if (Household *h = list[pick(s, list.size())]; !who || (retires ? h->nest > who->nest : h->kids.size() < who->kids.size())) who = h;
      if (more["tomas"] > 0 && g.id != "tomas" && !who->leaves) {
        s.eco.money.at(g.id) -= who->savings, s.eco.money.at("tomas") += who->savings; // it keeps what it saved
        who->join("tomas"), who->job = Job::Own, more["tomas"]--;
        stopWork(s, *who);
      } else {
        gone.push_back(who->id);
        heir(s, g.id, *who, gone);
      }
    }
  }
  all.list.erase(std::remove_if(all.list.begin(), all.list.end(), [&](const Household &h) { return std::find(gone.begin(), gone.end(), h.id) != gone.end(); }), all.list.end());
  for (auto &h : all.list) h.leaves = false;
  for (const auto &g : s.groups)
    for (; more[g.id] > 0; more[g.id]--) {
      Household h;
      h.id = ++all.last;
      h.join(g.id);
      h.trust = fine(g.trust), h.mood = fine(g.mood.value_or(50)), h.level = fine(standing(s, whoIs(s, g))); // like its new neighbours
      h.speaks = std::none_of(all.list.begin(), all.list.end(), [&](const Household &x) { return x.speaks && x.group == g.id; });
      all.list.push_back(std::move(h));
    }
}
/** The children of each age */
void children(State &s, const Group &g, const Members &list) {
  std::vector<int> more = g.kids;
  for (const auto *h : list) for (const int age : h->kids) more[age]--;
  for (int age = 0; age < static_cast<int>(more.size()); age++) {
    for (; more[age] < 0; more[age]++)
      for (size_t i = 0, at = pick(s, list.size()); i < list.size(); i++) {
        auto &kids = list[(at + i) % list.size()]->kids;
        const auto k = std::find(kids.begin(), kids.end(), age);
        if (k == kids.end()) continue;
        kids.erase(k);
        break;
      }
    for (; more[age] > 0; more[age]--) {
      Household *a = list[pick(s, list.size())], *b = list[pick(s, list.size())]; // few families are very large
      (b->kids.size() < a->kids.size() ? b : a)->kids.push_back(age);
    }
  }
}
constexpr double DETOUR = 0.2; // minutes further that a factory looks for each point of wear, before it takes somebody who is worn down
/** Of those who look for work, the one with the shortest way to a factory. Whoever is worn down seems further away. */
Household *nearest(const State &s, const Members &free, Household *any) {
  if (!s.map) return any;
  double least = 0;
  Household *best = nullptr;
  for (Household *h : free) {
    const int home = homeLot(s, *h);
    if (home < 0) continue;
    for (const auto &f : s.firms) if (s.lot(f.lot)->on) if (const double x = minutes(s, home, f.lot) + h->worn * DETOUR; !best || x < least) best = h, least = x;
  }
  return best ? best : any;
}
void jobs(State &s, const Group &g, const Members &list) {
  auto more = work(g);
  for (const auto *h : list) more[static_cast<int>(h->job)]--;
  for (int to = 0; to < JOBS; to++)
    while (more[to] > 0) {
      Members free; // whoever has work that no longer exists
      for (auto *h : list) if (more[static_cast<int>(h->job)] < 0) free.push_back(h);
      if (free.empty()) break;
      Household *h = free[pick(s, free.size())];
      // Employers pass over those who have been out for long. After a few tries they take whoever comes.
      if (to == static_cast<int>(Job::Other) && s.facts.rule("jobs") > 0) for (Household *x : free) { if (x->job == Job::Idle && x->weeks > h->weeks) h = x; } // public works take whoever has been out for longest
      else if (to != static_cast<int>(Job::Idle)) for (int i = 0; i < 6 && h->worn > 0 && passedOver(*h, next(s.houses->rng)); i++) h = free[pick(s, free.size())];
      if (to == static_cast<int>(Job::Factory)) h = nearest(s, free, h);
      more[static_cast<int>(h->job)]++;
      h->job = static_cast<Job>(to);
      more[to]--;
    }
}
/** Shares out in whole crowns what is left over when the groups are split. Nobody falls below zero. */
void purses(State &s, const Group &g, const Members &list) {
  double left = s.eco.money.at(g.id);
  for (const auto *h : list) left -= h->savings;
  while (left != 0) {
    Members who;
    for (auto *h : list) if (left > 0 || h->savings > 0) who.push_back(h);
    if (who.empty()) break;
    const double n = static_cast<double>(who.size()), each = std::floor(std::abs(left) / n);
    if (each == 0) { // less than a crown for each: a few get or pay one
      for (size_t i = 0, at = pick(s, who.size()); i < std::abs(left); i++) who[(at + i) % who.size()]->savings += left > 0 ? 1 : -1;
      break;
    }
    for (auto *h : who) {
      const double x = left > 0 ? each : -std::min(each, h->savings);
      h->savings += x;
    }
    left = s.eco.money.at(g.id);
    for (const auto *h : list) left -= h->savings;
  }
}
/** The town knows how many adults had a schooling, but not who. Trades that need it come first. */
void schools(State &s) {
  for (const School k : {Basic, Trade, Degree}) {
    int more = target(s, k);
    for (const auto &h : s.houses->list) if (h.school & k) more--;
    while (more != 0) {
      Members first, rest;
      for (auto &h : s.houses->list) {
        if (((h.school & k) != 0) == (more > 0)) continue;
        const Profile &p = *h.kind;
        const bool fits = k == Trade ? p.is("mill") || p.is("build") || p.is("kiln") : k == Degree ? p.trained : !p.is("pension");
        (fits == (more > 0) ? first : rest).push_back(&h);
      }
      const Members &who = first.empty() ? rest : first;
      if (who.empty()) break;
      const int n = std::min<int>(std::abs(more), static_cast<int>(who.size()));
      for (int i = 0, at = pick(s, who.size()); i < n; i++) who[(at + i) % who.size()]->school ^= k;
      more += more > 0 ? -n : n;
    }
  }
}
} // namespace

void Household::join(const std::string &id) { group = id, kind = &profile(id); }
void split(State &s) {
  s.houses = Households{s.rng ^ 0x5bd1e995, 0, {}};
  settle(s);
  // Some have saved more than others
  for (const auto &g : s.groups) {
    const Members list = of(s, g.id);
    std::vector<double> part;
    for (size_t i = 0; i < list.size(); i++) part.push_back(0.4 + 1.2 * next(s.houses->rng));
    const double all = std::accumulate(part.begin(), part.end(), 0.0), money = std::max(0.0, s.eco.money.at(g.id));
    for (size_t i = 0; i < list.size(); i++) list[i]->savings = std::floor(money * part[i] / all);
    purses(s, g, list);
  }
  follow(s);
  average(s);
  stock(s);
}
void follow(State &s) {
  if (!s.houses) return;
  settle(s);
  for (const auto &g : s.groups) {
    const Members list = of(s, g.id);
    if (list.empty()) continue;
    children(s, g, list);
    jobs(s, g, list);
  }
  schools(s);
  findPlaces(s);
  average(s);
}
void olderKids(State &s) {
  if (!s.houses) return;
  for (auto &h : s.houses->list) {
    for (int &age : h.kids) age++;
    h.kids.erase(std::remove_if(h.kids.begin(), h.kids.end(), [](int age) { return age >= GROWN; }), h.kids.end());
  }
}
std::vector<std::string> mismatches(const State &s) {
  std::vector<std::string> out = misplaced(s);
  for (auto &x : misplacedGoods(s)) out.push_back(std::move(x));
  if (!s.houses) return out;
  for (auto &x : misplacedKin(s)) out.push_back(std::move(x));
  const auto same = [&](const std::string &what, double have, double want) { if (have != want) out.push_back(what + ": " + whole(have) + " instead of " + whole(want)); };
  int basic = 0, trade = 0, degree = 0;
  std::vector<int> ids;
  for (const auto &h : s.houses->list) if (h.trust < 0 || h.trust > 100 || h.mood < 0 || h.mood > 100 || h.owes < 0 || (s.plan() && (h.owes || h.barred)) || (h.home >= 0 && h.barred) || h.weeks < 0 || h.worn < 0 || h.worn > 100 || (s.plan() && h.weeks)) out.push_back("household " + std::to_string(h.id) + " has impossible numbers");
  for (const auto &h : s.houses->list) {
    basic += (h.school & Basic) != 0, trade += (h.school & Trade) != 0, degree += (h.school & Degree) != 0;
    ids.push_back(h.id);
    if (h.nest < 0) out.push_back("household " + std::to_string(h.id) + " owes its old age");
    if (h.savings < 0) out.push_back("household " + std::to_string(h.id) + " is below zero");
  }
  std::sort(ids.begin(), ids.end());
  if (std::adjacent_find(ids.begin(), ids.end()) != ids.end()) out.push_back("two households have the same number");
  same("basic schooling", basic, target(s, Basic)), same("trade", trade, target(s, Trade)), same("degree", degree, target(s, Degree));
  double nest = 0;
  for (const auto &h : s.houses->list) nest += h.nest;
  if (const auto i = s.eco.money.find("nest"); nest != 0 || i != s.eco.money.end()) same("savings for old age", nest, i == s.eco.money.end() ? 0 : i->second);
  for (const auto &g : s.groups) {
    if (g.out < 0 || g.moved < 0 || g.out + g.moved > g.n) out.push_back(g.id + ": more jobs are counted than households");
    int n = 0, speaks = 0;
    double money = 0, trust = 0;
    std::array<int, JOBS> job{};
    std::vector<int> kids(g.kids.size());
    for (const auto &h : s.houses->list) {
      if (h.group != g.id) continue;
      n++, speaks += h.speaks, money += h.savings, trust += h.trust, job[static_cast<int>(h.job)]++;
      for (const int age : h.kids) kids.at(age)++;
    }
    same(g.id + " households", n, g.n), same(g.id + " characters", speaks, 1), same(g.id + " savings", money, s.eco.money.at(g.id));
    if (n && std::abs(trust / n - g.trust) > 1e-9) out.push_back(g.id + " trust is not the average of its households");
    for (size_t i = 0; i < kids.size(); i++) same(g.id + " children of " + std::to_string(i), kids[i], g.kids[i]);
    const auto want = work(g);
    for (int i = 0; i < JOBS; i++) same(g.id + " " + JOB_NAMES[i], job[i], want[i]);
  }
  return out;
}

Households Households::read(const Json &j) {
  const auto number = [](const Json &h, const char *k) { const Json *v = h.find(k); return v ? v->number() : 0; };
  Households x{static_cast<int32_t>(j.at("rng").number()), j.at("last").integer(), {}};
  for (const auto &h : j.at("list").items) {
    const auto job = std::find(JOB_NAMES.begin(), JOB_NAMES.end(), h.at("job").text());
    if (job == JOB_NAMES.end()) throw std::runtime_error("unknown job: " + h.at("job").text());
    x.list.push_back({h.at("id").integer(), h.at("group").text(), &profile(h.at("group").text()), static_cast<Job>(job - JOB_NAMES.begin()), h.at("school").integer(), h.at("savings").number(), h.truth("speaks"), h.at("kids").integers(), h.find("home") ? h.at("home").integer() : -1, h.word("camp"), h.word("work"), h.find("at") ? h.at("at").integer() : -1, number(h, "trust"), number(h, "mood"), number(h, "level"), number(h, "owes"), static_cast<int>(number(h, "barred")), static_cast<int>(number(h, "weeks")), number(h, "worn"), static_cast<int>(number(h, "with")), static_cast<int>(number(h, "guest")), static_cast<int>(number(h, "care")), number(h, "nest")});
  }
  return x;
}
Json Households::write() const {
  Json j = Json::object(), rows = Json::array();
  for (const auto &h : list) {
    Json x = Json::object();
    x["id"] = h.id, x["group"] = h.group, x["job"] = JOB_NAMES[static_cast<int>(h.job)], x["school"] = h.school, x["savings"] = h.savings;
    if (h.speaks) x["speaks"] = true;
    x["kids"] = Json::list(h.kids);
    if (h.home >= 0) x["home"] = h.home;
    if (!h.camp.empty()) x["camp"] = h.camp;
    if (!h.work.empty()) x["work"] = h.work;
    if (h.at >= 0) x["at"] = h.at;
    x["trust"] = h.trust, x["mood"] = h.mood, x["level"] = h.level;
    if (h.owes > 0) x["owes"] = h.owes;
    if (h.barred) x["barred"] = h.barred;
    if (h.weeks) x["weeks"] = h.weeks;
    if (h.worn > 0) x["worn"] = h.worn;
    if (h.with) x["with"] = h.with;
    if (h.guest) x["guest"] = h.guest;
    if (h.care) x["care"] = h.care;
    if (h.nest) x["nest"] = h.nest;
    rows.items.push_back(std::move(x));
  }
  j["rng"] = static_cast<int>(rng), j["last"] = last, j["list"] = std::move(rows);
  return j;
}
} // namespace commcap
