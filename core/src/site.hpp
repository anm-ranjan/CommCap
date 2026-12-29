// What the place of a home is worth. Capitalist side only: near the centre rents are higher, and further out they are lower. The decisions are in docs/centre-and-suburbs.md.
// Lot::worth is 1 on average over all homes that people live in, so places change who pays how much and not what the town pays.
#pragma once
#include "state.hpp"

namespace commcap {
/** Minutes to the crossing in the Old Town where both main roads meet */
double toCentre(const State &, int lot);
/** The rent of a home in this place */
double rentAt(const State &, int lot);
/** The rent this household pays, or would pay in its part of town if it has no home */
double rentOf(const State &, const Household &);
/** One week: the worth of every place moves slowly towards what it is today, for example after a bridge or a tram */
void placesWorth(State &);
/** What a home costs this household, in minutes a day: the way to work, and the rent, which weighs more on those with little. The wealthy like to live near the centre. */
struct Wish {
  double way = 1, crown = 0, near = 0; // the weight of a minute to work, minutes that one crown of rent is worth, and minutes for each minute further from the centre
  static Wish of(const State &, const Household &);
};
} // namespace commcap
