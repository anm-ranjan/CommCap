// Electric power: what homes and factories ask for, and how much of it there is. From js/electric.js. One unit is what one home needs.
#pragma once
#include "state.hpp"

namespace commcap {
constexpr double POWER = 260; // homes one station can serve
constexpr double FULL = 4, TURBINES = 3; // the largest station, and how often it can get new turbines. Each set gives as much as one enlargement.
constexpr double HALL_WATTS = 60, LOOM_WATTS = 40, WATT_PRICE = 0.4;
constexpr double COAL = 30.0 / 260; // coal for one unit in a week: a busy station burns 30
constexpr double FIRST_COAL = 300;  // comes with a new station
constexpr double SEA = 4, PITS = 8, SAVE = 4; // weeks an order is at sea, and weeks the miners stay out. With coal for fewer weeks than SAVE, the stations save.
constexpr double STRIKE = 1.8, CALM = 0.12; // how dear coal gets during a strike, and how fast the price comes down again, each week
/** What one factory, the mill, and all of them ask for */
double watts(const State &, const Firm &);
double millWatts(const State &);
double factoryWatts(const State &);
/** What the station can give at most */
double capacity(const State &);
/** The project that gives more power now: a larger station, and at full size new turbines */
const char *growth(const State &);
/** What the stations can give with the coal in store. With less than four weeks of it they save, so the lights never go out at once. */
double output(const State &);
/** What the stations would burn in a week if there were always enough coal */
double coalNeed(const State &);
/** Coal, and not the size of the stations, holds the power back */
bool coalShort(const State &, double homes);
/** The share that homes get of what they ask for, 0 to 1. The setting "first": 0 everybody alike, 1 homes first, 2 factories first */
double gridShare(const State &, double homes);
/** The same for the mill and the factories, with the wishes of last week */
double workShare(const State &);
/** Machines with power make more. Without a station every factory runs its own small steam engine. */
double powered(const State &);
/** Where the smoke of the stations comes down, and how much of it there is */
std::string smokeAt(const State &);
double smoke(const State &);
/** Once a week the stations burn coal, and the town orders what its store will lack */
void coalWeek(State &);
} // namespace commcap
