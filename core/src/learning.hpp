// Schooling on three levels. Children carry what they really got into adult life. From js/learning.js.
#pragma once
#include "state.hpp"

namespace commcap {
struct Bills { double primary, trades, university; };
/** What schools cost this week */
Bills bills(const State &);
/** Trained people the machines in town need now */
double wanted(const State &);
/** How many workshops of graduates the town could carry */
int shopRoom(const State &);
/** Once a week, after people have come and gone */
void learning(State &);
/** Once a year, with the birthdays. up: children who have just grown up. */
void schoolYear(State &, int up);
} // namespace commcap
