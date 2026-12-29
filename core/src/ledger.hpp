// The only ways money and goods move. From js/rules.js.
#pragma once
#include "state.hpp"
#include "who.hpp"

namespace commcap {
/** Whole crowns from one purse to another. Returns what was paid. why: only for payments of the town. by: which households of a group it belongs to. */
double pay(State &, const std::string &from, const std::string &to, double amount, const char *why = nullptr, By by = By::Each);
/** The same, by the weight of each household of the group that pays, or that is paid by somebody who is not a group */
double pay(State &, const std::string &from, const std::string &to, double amount, const char *why, const std::vector<double> &weight);
/** at: where they are made or unloaded. Only matters once goods have places. */
void make(State &, const std::string &good, double n, const Spot &at = "harbour");
/** Takes goods from the stores, as many as there are. Returns how many. */
double use(State &, const std::string &good, double n);
/** The same, for somebody who needs them in one place. The nearest stores first, and carts bring them. */
double use(State &, const std::string &good, double n, const Spot &near, bool owed = false);
/** Says something once, and not again for a while */
void tell(State &, const std::string &key, const std::string &text, const std::string &tone, std::optional<std::string> id = {}, int gap = 40);
/** Changes the trust of some groups. An empty list means everybody. */
void like(State &, const std::vector<std::string> &ids, double v);
/** 12,000 */
std::string thousands(double);
const char *goodName(const std::string &good);
} // namespace commcap
