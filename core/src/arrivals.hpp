// Families who come in waves: from a war, from the villages or from a rival port. From js/arrivals.js.
#pragma once
#include "state.hpp"

namespace commcap {
/** What the town will lack most, counted with building sites as finished. Nothing: there is room for all. */
struct Shortage { std::string name; double need = 0, short_ = 0; };
std::optional<Shortage> shortage(const State &);
/** Once a week, on both sides */
void arrivals(State &);
} // namespace commcap
