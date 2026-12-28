// What long joblessness does to the neighbours. A street is a shop and everybody who buys there. The design is in docs/unemployment.md.
// Only the capitalist side, and only with goods in places. Everything grows and fades gradually and has an upper limit, so that a town can recover from its worst year.
#pragma once
#include "state.hpp"

namespace commcap {
/** One week in every street: theft, stolen goods, and shutters that close or open. After hardship(). */
void streets(State &);
/** Points of rest that a household loses because it does not feel safe */
double unsafe(const State &, const Household &);
/** Points of cost that a household loses because part of its shop has closed */
double missed(const State &, const Household &);
/** The part of its shop that has closed for a household, 0 to 0.5 */
double shuttered(const State &, const Household &);
/** Who lives around a shop, and how many of them are badly worn down */
struct Street { int n = 0, worn = 0; double press = 0; };
std::map<int, Street> neighbours(const State &);
} // namespace commcap
