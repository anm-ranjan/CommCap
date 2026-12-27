// One week of the whole game. From js/rules.js.
#pragma once
#include "state.hpp"

namespace commcap {
/** One step is one week. Does nothing when the vote is over. */
void step(State &);
// Parts that both sides share
/** Fever, doctors, closed harbours and everything else that ends by itself */
void countDown(State &);
/** Cottages that private builders finish */
void finishCottages(State &);
/** Cars wear out the roads */
double carWear(State &);
/** Moods, trust, and families who leave, arrive or retire */
void peopleWeek(State &);
/** Politics, the records, and the vote at the end of a term */
void finishWeek(State &);
} // namespace commcap
