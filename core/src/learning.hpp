// Schooling on three levels. Children carry what they really got into adult life. From js/learning.js.
#pragma once
#include "state.hpp"

namespace commcap {
struct Bills { double primary, trades, university; };
/** How good the primary schools are, how much of it children get, and how many adults had a full schooling. Each about 0 to 1. */
double care(const State &);
/** The share of the children who find a place at a primary school */
double seats(const State &);
double lessons(const State &);
double basic(const State &);
constexpr double FITTERS = 10; // trained people who must be free before an engine works can open
/** How well young people are trained, and how many adults have a trade */
double training(const State &);
double trained(const State &);
/** How well machines are looked after, and engine works can run. 1: there are enough trained people. */
double skillFit(const State &);
double engineFit(const State &);
double loomFit(const State &);
/** What schooling adds to everybody's work, and graduates to every product */
double reading(const State &);
double ideas(const State &);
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
