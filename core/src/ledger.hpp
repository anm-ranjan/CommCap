// The only ways money and goods move. From js/rules.js.
#pragma once
#include "state.hpp"
#include "who.hpp"

namespace commcap {
/** Whole crowns from one purse to another. Returns what was paid. why: only for payments of the town. by: which households of a group it belongs to. */
double pay(State &, const std::string &from, const std::string &to, double amount, const char *why = nullptr, By by = By::Each);
/** The same, by the weight of each household of the group that pays */
double pay(State &, const std::string &from, const std::string &to, double amount, const char *why, const std::vector<double> &weight);
void make(State &, const std::string &good, double n);
/** Takes goods from the store, as many as there are. Returns how many. */
double use(State &, const std::string &good, double n);
/** Says something once, and not again for a while */
void tell(State &, const std::string &key, const std::string &text, const std::string &tone, std::optional<std::string> id = {}, int gap = 40);
/** Changes the trust of some groups. An empty list means everybody. */
void like(State &, const std::vector<std::string> &ids, double v);
/** 12,000 */
std::string thousands(double);
const char *goodName(const std::string &good);
} // namespace commcap
