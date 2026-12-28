// How long households are out of work, and how far that wears them down. The design is in docs/unemployment.md.
// Only with households. Whoever is worn down drinks and falls ill (reason "drink"), and is passed over more often when work is given out.
#pragma once
#include "state.hpp"

namespace commcap {
/** One more week in work or out of it, once at the end of each week. Capitalist side only: on the other side nobody is officially out of work, and spirits.hpp takes this part. */
void hardship(State &);
/** Points of health that drinking and illness cost a household. They begin small. */
/** What a youth and family centre changes: falling, and getting up again. Families with children gain most. 1: nothing. */
struct Help { double fall = 1, rise = 1; };
Help helped(const State &, const Household &);
double drinking(const Household &);
/** Whether an employer passes somebody over this time, for a roll of the dice from 0 to 1. Nobody is passed over every time. */
bool passedOver(const Household &, double dice);
} // namespace commcap
