// Who gets which home on the communist side, where the state gives them out. The setting "allot" has three rules, see docs/centre-and-suburbs.md.
#pragma once
#include "state.hpp"
#include <set>

namespace commcap {
enum Allot { ByWork, ByWait, ByFavour }; // the values of the setting. ByWork is how it always was, so old saves keep it.
/** The rule in force. ByWork on the capitalist side. */
Allot allotment(const State &);
/** Officials, and the most loyal of the others */
std::set<int> favoured(const State &);
/** How much more often the favoured live near the centre than their number explains, from 0 to 1. Everybody can see it. */
double favours(const State &);
/** Officials first: each month some of the favoured take homes near the centre from others, who get theirs. Nobody asks the others. */
void favourHomes(State &);
} // namespace commcap
