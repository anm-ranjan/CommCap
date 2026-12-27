// Every decision of the player goes through act(). It returns nothing when it worked, and otherwise a sentence with the reason. From js/rules.js.
#pragma once
#include "state.hpp"

namespace commcap {
/** byFoe: the opponent governs through the same decisions, which stay out of the log because a replay repeats them */
std::optional<std::string> act(State &, const Json &action, bool byFoe = false);
/** Doctors from abroad end a fever this many weeks sooner. Why they cannot come now, or nothing. */
constexpr double DOCTOR_WEEKS = 6;
std::optional<std::string> noDoctors(const State &);
} // namespace commcap
