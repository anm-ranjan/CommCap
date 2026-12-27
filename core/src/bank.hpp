// The bank whose credit can run too hot, small businesses, big firms and the court. From js/capital.js.
#pragma once
#include "politics.hpp"
#include "state.hpp"

namespace commcap {
/** How thin the ice under the bank is, 0 to 1 */
double strain(const State &);
/** How hard the brake bites when the bank must reach a stricter rule, 0 to 1 */
double squeeze(const State &);
/** Chance per week that everybody wants their savings back */
double risk(const State &);
/** Chance of winning in court now */
double chance(const State &);
// Once a week
void services(State &);
void bank(State &);
void bigFirms(State &);
/** Your answers to a run on the bank and to a gift, and the law, the case and its end */
void answerBankRun(State &, int option);
void answerGift(State &, int option);
Answer actCapital(State &, const std::string &action);
} // namespace commcap
