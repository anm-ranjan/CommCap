// What becomes of pensioners who can no longer pay for a home. The steps are in docs/old-age.md. First family, on the capitalist side only, then a state-run home on both sides, then the street.
// A state-run home rents rooms in standing homes. Two residents take the space of one household, so it frees homes.
#pragma once
#include "state.hpp"

namespace commcap {
/** Whether a pensioner has family in town. About two of three do, and it never changes. */
bool hasKin(const Household &);
/** Weeks of unpaid rent after which a household loses its home. All pensions fall together, so owners do not lose patience with all pensioners in one week. */
double evictedAfter(const Household &);
/** Weeks of unpaid rent after which a pensioner gives up the home. Not the same for everybody, so that they do not all go in one week. */
double patience(const Household &);
/** Moves a pensioner in with a family that has work and no debts. False: there is none. */
bool moveIn(State &, Household &);
/** Places the town pays for and a pensioner can take, if enough of the pension is left after the own share. False: no place, or too poor. */
bool enterHome(State &, Household &);
/** Whether the pension leaves a resident a little pocket money after the own share */
bool affords(const State &);
/** Whether all places in state-run homes are taken */
bool homesFull(const State &);
/** Whether a household without a home could get a room there: rooms are rented in standing homes, so one of them has to be free */
bool roomLeft(const State &);
/** How many live in state-run homes */
int residents(const State &);
/** One week of the state-run homes: residents pay their share, the town pays staff, rooms and food. part: of the bills that the town can pay */
void careWeek(State &, double part);
/** How much of a home of its own a household takes: none with family, half of one in a state-run home */
inline double space(const Household &h) { return h.with ? 0 : h.care ? 0.5 : 1; }
/** Homes that the whole town takes up */
double taken(const State &);
/** Once a week, before homes are given out: who has to leave the family, and who can pay for a home again */
void kin(State &);
/** Whoever lives with family moves along with it. False: a family has lost its home, and the pensioner needs another one. */
bool moveAlong(State &);
/** Everything that does not add up */
std::vector<std::string> misplacedKin(const State &);
} // namespace commcap
