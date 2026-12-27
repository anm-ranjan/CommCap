#include "people.hpp"
#include "profile.hpp"
#include "learning.hpp"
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
    s.folk.left++;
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
