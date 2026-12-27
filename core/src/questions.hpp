// What pushes back: warnings, disasters, partners who change, and people who ask for a decision. From js/rules.js, js/planned.js and js/capital.js.
#pragma once
#include "state.hpp"

namespace commcap {
/** How many answers a question has. 0: there is no such question. */
int answers(const std::string &question);
/** The answer that leaves people alone, or -1 */
int harshAnswer(const std::string &question);
/** Answers the question that is open now */
void answer(State &, int option);
/** Draws when nature strikes in the coming term */
void drawFate(State &);
/** Once a week, on both sides */
void events(State &);
} // namespace commcap
