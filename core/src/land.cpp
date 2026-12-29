#include "land.hpp"
#include "kin.hpp"
#include "ledger.hpp"
#include "works.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr double SPARE = 1.04;                       // builders keep some homes ahead of the need, because land is cheap here
constexpr double WAGES = 1500, TIMBER = 6, BRICKS = 9, BRICK = 96, WOOD = 70; // for one house, as in the old streets
constexpr double PURSE = 4500, TREASURY = 3000, YARD_TIMBER = 26, YARD_BRICKS = 30; // below these nobody starts
constexpr int EVERY = 6, WEEKS = 10, SHOP_AFTER = 4; // weeks from one start to the next, weeks to build, houses before the shop comes
bool here(const Lot &l, const std::string &d) { return l.land && l.d == d; }
bool rising(const Lot &l) { return l.rise.value_or(0) != 0; }
/** The plot that comes next: a shop once some families live there, and else a house. Null when all are taken. */
Lot *nextPlot(State &s, const std::string &d) {
  const auto homes = std::count_if(s.lots.begin(), s.lots.end(), [&](const Lot &l) { return here(l, d) && l.kind == "cottage" && l.on; });
  Lot *house = nullptr;
  for (auto &l : s.lots) {
    if (!here(l, d) || l.on || rising(l)) continue;
    if (l.kind == "shop" && homes >= SHOP_AFTER) return &l;
    if (l.kind == "cottage" && !house) house = &l;
  }
  return house;
}
} // namespace

bool landLeft(const State &s, const std::string &d) { return s.houses && std::any_of(s.lots.begin(), s.lots.end(), [&](const Lot &l) { return here(l, d) && !l.as.empty(); }); }
bool landOpen(const State &s, const std::string &d) { return s.houses && std::any_of(s.lots.begin(), s.lots.end(), [&](const Lot &l) { return here(l, d) && l.kind != "taken"; }); }
void openLand(State &s, const std::string &d) {
  for (auto &l : s.lots) if (here(l, d) && !l.as.empty()) l.kind = l.as, l.as.clear();
}
std::optional<std::string> landWaits(const State &s, const std::string &d) {
  if (std::any_of(s.lots.begin(), s.lots.end(), [&](const Lot &l) { return here(l, d) && rising(l); })) return {};
  const Lot *next = nextPlot(const_cast<State &>(s), d);
  if (!next) return "Every plot for a house is taken here. Flats bring more homes.";
  const auto started = std::count_if(s.lots.begin(), s.lots.end(), [](const Lot &l) { return l.kind == "cottage" && rising(l); });
  if (next->kind != "shop" && homes(s) + static_cast<double>(started) * 5 >= (taken(s) + s.young / 2.0) * SPARE) return "The town has enough homes now, so nobody builds.";
  if (s.eco.goods.at("timber") < YARD_TIMBER) return "The builders wait for timber.";
  if (s.eco.goods.at("bricks") < YARD_BRICKS) return "The builders wait for bricks.";
  if (s.plan() ? s.eco.money.at("state") < TREASURY : s.eco.money.at("owners") < PURSE) return s.plan() ? "The treasury has no money for houses." : "The owners have no money for houses now.";
  return {};
}
void settle(State &s) {
  if (!s.houses || s.week % EVERY != EVERY / 2) return;
  for (const std::string d : {"harbour", "old", "quarry"}) {
    if (!landOpen(s, d) || landWaits(s, d)) continue;
    if (std::any_of(s.lots.begin(), s.lots.end(), [&](const Lot &l) { return here(l, d) && rising(l); })) continue;
    Lot &l = *nextPlot(s, d);
    if (s.plan()) pay(s, "state", "build", WAGES, "Public works"), pay(s, "state", "kiln", BRICKS * BRICK, "Public works");
    else pay(s, "owners", "build", WAGES), pay(s, "owners", "state", TIMBER * WOOD, "Timber sold"), pay(s, "owners", "kiln", BRICKS * BRICK);
    use(s, "timber", TIMBER, l.id);
    use(s, "bricks", BRICKS, l.id);
    l.rise = WEEKS;
    s.eco.workLeft += WEEKS * 12;
  }
}
} // namespace commcap
