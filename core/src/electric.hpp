// Electric power: what homes and factories ask for, and how much of it there is. From js/electric.js. One unit is what one home needs.
#pragma once
#include "state.hpp"

namespace commcap {
constexpr double POWER = 260; // homes one station can serve
constexpr double HALL_WATTS = 60, LOOM_WATTS = 40, WATT_PRICE = 0.4;
/** What one factory, the mill, and all of them ask for */
double watts(const State &, const Firm &);
double millWatts(const State &);
double factoryWatts(const State &);
/** The share that everybody gets of what they ask for, 0 to 1. Homes and factories share alike. */
double gridShare(const State &, double homes);
double gridShare(const State &); // with the wishes of last week
/** Machines with power make more. Without a station every factory runs its own small steam engine. */
double powered(const State &);
} // namespace commcap
