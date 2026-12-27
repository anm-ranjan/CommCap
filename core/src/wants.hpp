// What people want beyond the basics: tea and coffee, household machines, cars. From js/wants.js.
#pragma once
#include "profile.hpp"
#include "state.hpp"

namespace commcap {
enum Want { Tea, Appliances, Cars, WANTS };
using Wishes = std::array<double, WANTS>; // the share of a group that wants each thing
struct Supply { double want, pays, got, works, has, price; };
/** How far a group has come. It gets used to better pay only slowly. */
double standing(const State &, const Group &);
Wishes wishes(const State &, const Group &);
Wishes wanting(const State &); // households in the whole town
/** now: the wishes that set the price of tea, when they have changed since all was counted */
std::array<Supply, WANTS> supply(const State &, const Group &, const Wishes &all, const Wishes &now);
inline std::array<Supply, WANTS> supply(const State &s, const Group &g, const Wishes &all) { return supply(s, g, all, all); }
/** How much a better life weighs for this group */
double weight(const State &, const Group &);
/** Once a week: tea, machines and cars reach the people who can pay. Returns the ships this brings. */
double wantsWeek(State &);
/** The share of all households that own a car */
double driving(const State &);
struct WantRow { const char *name, *noWorks, *noGoods, *dear; double from, to, weight, cost; };
extern const std::array<WantRow, WANTS> LADDER;
/** What big shops add to every price, as a factor */
double markup(const State &);
} // namespace commcap
