// What people want beyond the basics: tea and coffee, household machines, cars. From js/wants.js.
#pragma once
#include "profile.hpp"
#include "state.hpp"
#include "who.hpp"

namespace commcap {
enum Want { Tea, Appliances, Cars, WANTS };
using Wishes = std::array<double, WANTS>; // the share of a group that wants each thing
struct Supply { double want, pays, got, works, has, price; };
/** How far people have come. They get used to better pay only slowly. */
double standing(const State &, const Who &);
Wishes wishes(const State &, const Who &);
Wishes wanting(const State &); // households in the whole town
/** What the town has for everybody alike this week: prices, goods, and the power and streets they need. Worked out once and used for every household. */
struct Offer { Wishes price, got, can; double tax, dole, bread, food, cloth, rent; bool plan; };
/** now: the wishes that set the price of tea, when they have changed since all was counted */
Offer offer(const State &, const Wishes &all, const Wishes &now);
std::array<Supply, WANTS> supply(const State &, const Who &, const Offer &);
/** How much a better life weighs */
double weight(const State &, const Who &);
/** Once a week: tea, machines and cars reach the people who can pay. Returns the ships this brings. */
double wantsWeek(State &);
/** The share of all households that own a car */
double driving(const State &);
struct WantRow { const char *name, *noWorks, *noGoods, *dear; double from, to, weight, cost; };
extern const std::array<WantRow, WANTS> LADDER;
/** What big shops add to every price, as a factor */
double markup(const State &);
} // namespace commcap
