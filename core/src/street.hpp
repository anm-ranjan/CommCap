// What long joblessness does to the neighbours. A street is a shop and everybody who buys there. The design is in docs/unemployment.md.
// Shutters close on the capitalist side only: a state shop has no owner who gives up. Only with goods in places. Everything grows and fades gradually and has an upper limit, so that a town can recover from its worst year.
#pragma once
#include "state.hpp"

namespace commcap {
/** One week in every street: theft, stolen goods, and shutters that close or open. After hardship(). */
void streets(State &);
/** How strong the patrols are, 0 to 1. An empty treasury pays for fewer of them. */
double patrols(const State &);
/** What the patrols cost in a week */
double patrolCost(const State &);
/** Points of faith that a household loses because it is watched. More where many are worn down, and most for them. */
double watched(const State &, const Household &, const struct Street &);
/** Points of rest that a household loses because it does not feel safe */
double unsafe(const State &, const Household &);
/** Points of cost that a household loses because part of its shop has closed */
double missed(const State &, const Household &);
/** Points of faith that a household loses because its street goes down and the town does too little about it. Capitalist side only. */
double ignored(const State &, const Household &, const struct Street &);
/** The part of its shop that has closed for a household, 0 to 0.5 */
double shuttered(const State &, const Household &);
/** Who lives around a shop, and how many of them are badly worn down. out, lost: the same for those still without work. help: how much of the blame public works, patrols and a centre take away, 0 to 1 */
struct Street { int n = 0, worn = 0, out = 0; double press = 0, lost = 0, help = 0; };
std::map<int, Street> neighbours(const State &);
} // namespace commcap
