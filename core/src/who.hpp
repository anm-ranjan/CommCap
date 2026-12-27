// Whose needs, purse and trust are meant: a whole group, or one household. The formulas are the same for both.
// Without households (s.houses) the groups decide, exactly as in the JavaScript rules. With them, every household decides
// for itself, and the numbers of a group are the sums and averages of its households.
#pragma once
#include "profile.hpp"
#include "state.hpp"
#include <functional>

namespace commcap {
struct Who {
  const Profile *p = nullptr;
  const char *d = "";          // the district it lives in
  double n = 1, out = 0;       // households, and those of them without work
  double eats = 1, money = 0;
  int kids = 0;
  const Household *h = nullptr; // nothing for a group
  bool owner() const { return p->owner(); }
  /** The trade it works in now. Whoever changed trades or lost the work is no weaver any more. */
  bool in(const char *trade) const { return p->is(trade) && (!h || h->job == Job::Own); }
};
Who whoIs(const State &, const Group &);
Who whoIs(const State &, const Household &);
/** Everybody who decides for themselves: the households, or the groups while there are none */
std::vector<Who> everybody(const State &);

/** The households of one group */
std::vector<Household *> members(State &, const std::string &group);
/** The district of the home, or of the trade for those without one */
const char *district(const State &, const Household &);

/** Which households of a group a payment belongs to */
enum class By { Each, Own, Factory, Service, Other, Idle, Savings };
/** Shares a sum among the households of a group in whole crowns. Below zero they pay it, and nobody falls below zero. pay() calls this. */
void spread(State &, const std::string &group, double sum, By, const std::string &firm);
/** The same, by the weight of each household in the order of members() */
void spread(State &, const std::string &group, double sum, const std::vector<double> &weight);
/** Everybody pays their own bill, as far as their money goes. Returns the sum. */
double collect(State &, const std::string &to, const std::function<double(const Who &)> &bill, const char *why = nullptr, const char *without = "");

/** Trust rises or falls by v, for a group or for those who live in a district */
void sway(State &, Group &, double v);
void swayDistrict(State &, const std::string &district, double inside, double outside);
/** Moves trust part of the way to the middle, when a new government begins */
void forgive(State &);
/** Brings trust, mood and the standard of living of the groups up to date: the averages of their households */
void average(State &);
/** Three decimals are enough for one household and keep saved games small */
inline double fine(double v) { return jsRound(v * 1000) / 1000; }
} // namespace commcap
