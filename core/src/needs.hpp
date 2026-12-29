// What people need, why they lack it, and how they feel. The reason shown is the reason calculated here.
// From needs() in js/rules.js and the parts of it in planned.js, capital.js, learning.js and wants.js.
#pragma once
#include "profile.hpp"
#include "state.hpp"
#include "who.hpp"

namespace commcap {
struct Reason {
  const char *why;
  double loss;
  Json facts; // the numbers the sentence needs
  int hit = 0;     // how many households of a group feel it. 0: the group was measured as a whole
  double most = 0; // the largest loss of a single one, in the district the facts speak of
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
/** Counts for the whole town, made once and used for everybody */
struct Town;
/** Everything a group lacks now. With households: the average of what each of them lacks. words: false leaves out the reasons, which is faster. */
Feelings needs(State &, const Group &, bool words = true);
/** The same for all groups, in their order. The town is counted only once. */
std::vector<Feelings> allNeeds(State &, bool words = true);
/** Everything one household lacks now */
Feelings needs(State &, const Household &, bool words = true);
/** The same for every household, in their order. The town is counted only once. */
std::vector<Feelings> eachNeeds(State &);
/** The needs that are not fulfilled, the most painful first */
std::vector<int> worst(const Feelings &);
/** Sets the mood of every household and every group */
void measure(State &);
/** 0: everyone has the same. 1: one household has all. */
double gini(const State &);
/** People at each state firm, with everybody you have moved. Tidies up shifts that no longer add up. */
std::vector<std::pair<std::string, double>> hands(State &);
std::vector<std::pair<std::string, double>> hands(const State &, std::vector<std::pair<std::string, double>> &shift);
double income(const State &, const Who &);
/** Savings there is nothing to buy with, 0 to 1 */
double idleCash(const State &);
} // namespace commcap
