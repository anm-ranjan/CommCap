// New land at the edge of a district, see docs/centre-and-suburbs.md. The town generator reserved its plots. The player pays for the streets, and the town builds there by itself.
// Only with households: without them nobody has an address.
#pragma once
#include "state.hpp"

namespace commcap {
/** Is there land here that nobody has opened yet? */
bool landLeft(const State &, const std::string &district);
/** Has it been opened? */
bool landOpen(const State &, const std::string &district);
/** The streets are ready, and every plot can be used */
void openLand(State &, const std::string &district);
/** Why nobody starts a house there now, or nothing when somebody does */
std::optional<std::string> landWaits(const State &, const std::string &district);
/** Every sixth week a new house: owners pay for it on the capitalist side, the treasury on the communist side */
void settle(State &);
} // namespace commcap
