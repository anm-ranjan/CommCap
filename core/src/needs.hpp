// What people need, why they lack it, and how they feel. The reason shown is the reason calculated here.
// From needs() in js/rules.js and the parts of it in planned.js, capital.js, learning.js and wants.js.
#pragma once
#include "profile.hpp"
#include "state.hpp"

namespace commcap {
struct Reason {
  const char *why;
  double loss;
  Json facts; // the numbers the sentence needs
};
struct NeedState {
  double value = 100, care = 1, pain = 0; // value: 100 is fulfilled
  std::vector<Reason> parts;              // the largest loss first
};
struct Feelings {
  std::array<NeedState, NEEDS> list;
  double mood = 0;
  Json write() const;
};
/** Everything one group lacks now */
Feelings needs(State &, const Group &);
/** The needs that are not fulfilled, the most painful first */
std::vector<int> worst(const Feelings &);
/** Sets the mood of every group */
void measure(State &);
/** 0: everyone has the same. 1: one household has all. */
double gini(const State &);
/** People at each state firm, with everybody you have moved. Tidies up shifts that no longer add up. */
std::vector<std::pair<std::string, double>> hands(State &);
std::vector<std::pair<std::string, double>> hands(const State &, std::vector<std::pair<std::string, double>> &shift);
double income(const State &, const Group &);
/** Savings there is nothing to buy with, 0 to 1 */
double idleCash(const State &);
} // namespace commcap
