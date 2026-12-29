#include "people.hpp"
#include "retire.hpp"
#include "profile.hpp"
#include "learning.hpp"
#include "ledger.hpp"
#include "needs.hpp"
#include "works.hpp"
#include <algorithm>
#include <string_view>

namespace commcap {
namespace {
constexpr double USUAL = 0.65; // children for each household that moves in
struct Person { const char *id, *name; int age; const char *heir, *tie; int stop; };
constexpr Person CAST[] = {
    {"themba", "Themba Nkosane", 44, "lindi", "", 65},   {"palesa", "Palesa Dune", 24, nullptr, "", 65},
    {"baraka", "Baraka Mosi", 52, "kito", "", 65},       {"ines", "Ines Falcato", 38, "marta", "", 65},
    {"tomas", "Tomas Reyk", 70, nullptr, "", 65},        {"nandi", "Nandi Marule", 36, "thandi", "", 65},
    {"rosa", "Rosa Quill", 44, "emil", "", 65},          {"karel", "Karel Voss", 48, "mila", "", 65},
    {"amara", "Amara Tobin", 30, nullptr, "", 65},       {"davi", "Davi Santor", 29, nullptr, "", 65},
    {"jonah", "Jonah Reef", 50, "milo", "", 65},         {"yara", "Yara Belmonte", 55, "clara", "", 70},
    {"lindi", "Lindi Nkosane", 8, nullptr, "daughter", 65}, {"kito", "Kito Mosi", 11, nullptr, "son", 65},
    {"marta", "Marta Falcato", 6, nullptr, "daughter", 65}, {"thandi", "Thandi Marule", 3, nullptr, "daughter", 65},
    {"emil", "Emil Quill", 10, nullptr, "son", 65},      {"mila", "Mila Voss", 12, nullptr, "daughter", 65},
    {"milo", "Milo Reef", 13, nullptr, "nephew", 65},    {"clara", "Clara Belmonte", 24, nullptr, "daughter", 65},
    {"hanne", "Hanne Reyk", 66, nullptr, "sister", 65},
};
const Person &person(std::string_view id) {
  for (const auto &p : CAST) if (id == p.id) return p;
  throw std::runtime_error("unknown character: " + std::string(id));
}
std::string &speaker(State &s, const std::string &id) {
  for (auto &c : s.castNow) if (c.first == id) return c.second;
  throw std::runtime_error("nobody speaks for " + id);
}
} // namespace

std::string named(const State &s, std::string text) {
  for (const auto &[id, now] : s.castNow) {
    if (now == id) continue;
    const std::string from = person(id).name, to = person(now).name;
    for (size_t at = 0; (at = text.find(from, at)) != std::string::npos; at += to.size()) text.replace(at, from.size(), to);
  }
  return text;
}
std::string fullName(const std::string &id) { return person(id).name; }
int kidsOf(const Group &g, int from, int to) { int n = 0; for (int i = from; i < to; i++) n += g.kids[i]; return n; }
double eats(const Group &g) { return g.n + 0.25 * (kidsOf(g) - g.n * profile(g.id).large); }
int pupils(const State &s) { int n = 0; for (const auto &g : s.groups) n += kidsOf(g, 6, 14); return n; }

void arrive(State &s, Group &g, int k, bool family) {
  g.n += k;
  s.folk.arrived += k;
  if (!family) return;
  for (int i = 0; i < k; i++)
    if (next(s.rng) < USUAL) {
      g.kids[floorInt(next(s.rng) * 14)]++;
      s.folk.came++;
    }
}
void leave(State &s, Group &g, int k) {
  for (int i = 0; i < k; i++) {
    const double each = static_cast<double>(kidsOf(g)) / g.n;
    int take = floorInt(each);
    if (next(s.rng) < each - take) take++;
    for (; take > 0; take--) {
      (*std::max_element(g.kids.begin(), g.kids.end()))--;
      s.folk.went++;
    }
    g.n--;
    if (g.out + g.moved > g.n) g.moved > 0 ? g.moved-- : g.out--; // everybody had changed trades, so the family that left did, too
    s.folk.left++;
  }
}
namespace {
bool working(const Group &g) { return !profile(g.id).is("pension") && !profile(g.id).owner(); }
double filled(const Group &g) { return static_cast<double>(g.n) / profile(g.id).start; }
/** How ready a group is to have children. 1 is usual. */
double wish(const Group &g, const Feelings &f) {
  return clamp(0.3 + (f.list[Home].value * 0.4 + f.list[Cost].value * 0.3 + g.trust * 0.45) / 100, 0.3, 1.5);
}
} // namespace
Group *opening(State &s, double factor, double plus) {
  Group *best = nullptr;
  for (auto &g : s.groups) {
    if (!working(g) || !(g.n < profile(g.id).start * factor + plus) || !(g.out < g.n * 0.1)) continue;
    if (!best || filled(g) < filled(*best) || (filled(g) == filled(*best) && g.id < best->id)) best = &g;
  }
  return best;
}
void families(State &s) {
  Due &d = s.due;
  Folk &f = s.folk;
  Group &old = s.group("tomas");
  const double part = 8.0 / YEAR;
  const auto all = allNeeds(s, false);
  for (size_t i = 0; i < all.size(); i++) {
    Group &g = s.groups[i];
    if (&g == &old) continue;
    double &born = d.born[g.id];
    born += g.n * 0.03 * part * wish(g, all[i]);
    for (; born >= 1; born--) g.kids[0]++, f.born++;
  }
  // Grown children found a household of their own once there is a home and a job. If they wait too long, they leave town.
  const double free = room(s);
  d.wed += s.young * 0.13 * free;
  while (d.wed >= 1) {
    Group *g = s.young > 1 ? opening(s, 1.4) : nullptr;
    if (!g) { d.wed = 0; break; }
    d.wed--;
    s.young -= 2;
    g->n++;
    f.formed++;
  }
  d.go += s.young * 0.06 * (opening(s, 1.4) ? 1 - free : 1);
  while (d.go >= 1) {
    d.go--;
    if (!s.young) break;
    s.young--;
    f.gone++;
    tell(s, "youngleave", "Grown children are leaving town. They found no home or no work here.", "bad", {}, 72);
  }
  std::vector<Group *> hands;
  double workers = 0;
  for (auto &g : s.groups) if (working(g) && g.n > 14 && g.n - g.moved > 1) hands.push_back(&g), workers += g.n;
  d.retire += workers / 125 * part;
  while (d.retire >= 1) {
    d.retire--;
    Group *most = nullptr;
    for (Group *g : hands) if (!most || filled(*g) > filled(*most) || (filled(*g) == filled(*most) && g->id < most->id)) most = g;
    if (s.houses && !s.plan() && !hands.empty()) { // people grow old in every trade. New households go where hands are missing.
      double x = next(s.houses->rng) * workers;
      for (Group *g : hands) if ((x -= g->n) <= 0) { most = g; break; }
    }
    if (!most) break;
    most->n--;
    if (most->out) most->out--;
    old.n++;
  }
  ownersRetire(s, old);
  // Good health care means longer lives, and more pensions
  d.old += old.n / (12 + 0.08 * needs(s, old, false).list[Health].value) * part;
  while (d.old >= 1) {
    d.old--;
    if (old.n < 10) break;
    old.n--;
    f.aged++;
  }
}
void birthdays(State &s) {
  int grown = 0;
  for (auto &g : s.groups) {
    const int up = g.kids.back();
    g.kids.pop_back();
    g.kids.insert(g.kids.begin(), 0);
    s.young += up;
    s.folk.grown += up;
    grown += up;
  }
  olderKids(s);
  schoolYear(s, grown);
  const int y = s.week / YEAR;
  for (auto &g : s.groups) {
    const std::string k = speaker(s, g.id);
    const Person &a = person(k);
    const int age = a.age + y;
    if (g.id == "tomas") {
      const bool waiting = !s.castRetired.empty();
      const std::string after = waiting ? s.castRetired.front() : k == "tomas" ? "hanne" : "";
      if (after.empty() || age < 78 || next(s.rng) >= (age - 76) * 0.05) continue;
      if (waiting) s.castRetired.erase(s.castRetired.begin());
      speaker(s, "tomas") = after;
      say(s, std::string(a.name) + " has died at " + std::to_string(age) + ". " + person(after).name + " speaks for the pensioners now.", "note", "tomas");
    } else if (a.heir && age >= a.stop && person(a.heir).age + y >= 20) {
      const Person &h = person(a.heir);
      speaker(s, g.id) = a.heir;
      if (g.id != "yara") s.castRetired.push_back(k);
      say(s, std::string(a.name) + " stops working at " + std::to_string(age) + ". " + h.name + ", " + std::to_string(h.age + y) + ", takes over: a " + h.tie + " in the same trade.", "note", g.id);
    }
  }
  s.vital = s.folk - s.folkWas;
  s.folkWas = s.folk;
}
} // namespace commcap
