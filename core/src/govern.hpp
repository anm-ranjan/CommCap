// The opponent in office. Governs through the same act() and the same remedies that the player sees. From js/politics.js.
#pragma once
#include "state.hpp"

namespace commcap {
/** The first orders after taking office. Each opponent follows a creed. */
void firstOrders(State &);
/** The opponent's decisions of this week. Makes the same kinds of mistakes as a player who follows a creed. */
void govern(State &);
} // namespace commcap
