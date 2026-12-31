// The opponent in office. Governs through the same act() and the same remedies that the player sees. From js/politics.js.
#pragma once
#include "state.hpp"

namespace commcap {
/** The first orders after taking office. Each opponent follows a creed. */
void firstOrders(State &);
/** The opponent's decisions of this week. Makes the same kinds of mistakes as a player who follows a creed. */
void govern(State &);
/** What an ordinary week brings the treasury from this town, without loans and building sites */
double balance(const State &);
/** What the building sites of this town still have to be paid */
double committed(const State &);
} // namespace commcap
