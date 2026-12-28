#include "goods.hpp"
#include "state.hpp"
#include <algorithm>
#include <stdexcept>

namespace commcap {
const std::vector<Good> GOODS = {
    // id, name, maker, base, norm, open, heat, world, store, offer, loads, home, homeUp, yard, reserve, load, shops
    {"food", "food", "", 0, 0, 0, 0, false, 0, 0, {120, 240, 400}, 0, 0, 0, 0, 100, true},
    {"timber", "timber", "", 0, 0, 126, 0.007, false, 0, 0, {6, 12, 20}, 0, 0, 70, 36, 6, false},
    {"bricks", "bricks", "", 0, 0, 140, 0.005, false, 0, 28, {15, 30, 50}, 0, 0, 0, 0, 9, false},
    {"cloth", "cloth", "mill", 6.3, 40, 9, 0.0008, true, 0, 60, {0, 0, 0}, 0, 0, 0, 0, 200, true},
    {"machines", "machines", "", 0, 0, 980, 0.04, false, 0, 0, {1, 2, 3}, 0, 0, 0, 0, 2, false},
    {"fish", "tinned fish", "cannery", 62, 26, 78, 0.004, true, 80, 40, {0, 0, 0}, 0.45, -0.2, 0, 0, 13, false},
    {"furniture", "furniture", "furniture", 148, 11, 185, 0.008, true, 40, 20, {0, 0, 0}, 0.35, 0.05, 0, 0, 6, false},
    {"engines", "engines", "engines", 368, 5, 460, 0.02, true, 16, 8, {0, 0, 0}, 0.2, 0.15, 0, 0, 3, false},
    {"appliances", "household machines", "appliances", 96, 17, 120, 0.006, true, 60, 30, {0, 0, 0}, 0, 0, 0, 0, 10, false},
    {"tea", "tea", "", 0, 0, 22, 0.0015, false, 0, 0, {60, 120, 240}, 0, 0, 0, 0, 100, true},
    {"coal", "coal", "", 0, 0, 2.8, 0.00002, false, 0, 0, {60, 120, 240}, 0, 0, 0, 0, 30, false},
};
const std::vector<Industry> INDUSTRIES = {
    {"cannery", "Cannery", "Reefline Foods", "fish", 26, 43, 1, "", 0, 0.1, false, {"harbour", "quarry"}},
    {"furniture", "Furniture works", "Alder and Pike", "furniture", 22, 47, 0.5, "timber", 0.08, 0.25, false, {"quarry", "harbour"}},
    {"engines", "Engine works", "Corvane Engines", "engines", 20, 56, 0.25, "", 0, 0.6, true, {"quarry", "harbour"}},
    {"appliances", "Household works", "Lumen and Hart", "appliances", 22, 50, 0.8, "", 0, 0.35, false, {"harbour", "quarry"}},
};
const Good *findGood(const std::string &id) { for (const auto &g : GOODS) if (id == g.id) return &g; return nullptr; }
const Good &goodOf(const std::string &id) {
  if (const Good *g = findGood(id)) return *g;
  throw std::runtime_error("unknown good: " + id);
}
const Industry *findIndustry(const std::string &id) { for (const auto &x : INDUSTRIES) if (id == x.id) return &x; return nullptr; }

void complete(State &s) {
  Economy &e = s.eco;
  for (const auto &g : GOODS) {
    for (Numbers *t : {&e.goods, &e.made, &e.used}) t->try_emplace(g.id, 0);
    if (g.open != 0) e.heat.try_emplace(g.id, 1);
    if (g.store != 0) e.own.try_emplace(g.id, 0);
    if (g.home != 0) e.home.try_emplace(g.id, 0);
    if (g.base == 0) continue;
    bool known = false;
    for (const auto &p : e.prices) known = known || p.good == g.id;
    if (!known) e.prices.push_back({g.id, 1, 0, 0, {}});
  }
  for (const auto &x : INDUSTRIES) {
    e.money.try_emplace(x.id, 0);
    if (!s.plan()) continue;
    s.facts.target.try_emplace(x.id, 100);
    auto &staff = s.facts.shift; // without an entry, people sent there would be lost
    if (std::none_of(staff.begin(), staff.end(), [&](const auto &y) { return y.first == x.id; })) staff.emplace_back(x.id, 0);
  }
}
} // namespace commcap
