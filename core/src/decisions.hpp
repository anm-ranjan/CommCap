// Every decision of the player goes through act(). It returns nothing when it worked, and otherwise a sentence with the reason. From js/rules.js.
// Not here yet: a term under the opponent. Starting one throws an error.
#pragma once
#include "state.hpp"

namespace commcap {
/** byFoe: the opponent governs through the same decisions, which stay out of the log because a replay repeats them */
std::optional<std::string> act(State &, const Json &action, bool byFoe = false);
} // namespace commcap
