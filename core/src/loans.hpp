// Money today against freedom tomorrow. From js/rules.js.
#pragma once
#include "state.hpp"

namespace commcap {
double debt(const State &);
/** Why this lender says no, or nothing */
std::optional<std::string> mayBorrow(const State &, const std::string &who, double size);
/** What the World Development Fund will ask for: a building the town lacks, and a policy that hurts somebody */
Json terms(const State &);
/** Takes a loan, or pays one back early. Returns the reason when it did not work. */
std::optional<std::string> borrow(State &, const std::string &who, double size);
std::optional<std::string> repay(State &, const std::string &who);
/** Once a week: money arrives, conditions are checked, and payments fall due */
void loans(State &);
} // namespace commcap
