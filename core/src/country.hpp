// Two towns under one government: one treasury, one set of laws, and the way between them. The design is in docs/second-town.md.
// The purse travels. Whichever town lives its week or decides something holds the whole treasury and the laws, and hands them on.
// So every rule reads them as it always did. In between, the treasury and the loans lie in the first town, the seat.
// One government also means one opponent, one party and one vote, in which every citizen counts the same.
#pragma once
#include "link.hpp"
#include "mayor.hpp"
#include "state.hpp"
#include <functional>

namespace commcap {
struct Country {
  State a, b;                    // a is the seat, and the town with the harbour
  Link link;
  bool own = false;              // for comparisons: each town keeps a treasury and laws of its own
  Mayors mayors;                 // who governs a town for the player
  std::vector<Json> log;         // [week, town, decision], in the order they were made
  static Country read(const Json &);
  Json write() const;
  State &town(int i) { return i ? b : a; }
};
/** One week in both towns and on the way between them */
void week(Country &);
/** A decision, made in one of the towns. Laws reach both. Returns why it did not work, or nothing. */
std::optional<std::string> act(Country &, int town, const Json &action);
/** Runs something in a town while it holds the treasury and the laws */
void holding(Country &, int town, const std::function<void(State &)> &);
/** Whether a decision changes a law of the country */
bool isLaw(const Json &action);
/** Whether a setting is chosen for each town. All others are laws of the country. */
bool townSetting(const std::string &);
/** How both towns do, for the buttons, the country page and the look back at the road */
Json glance(Country &);
/** Everything that does not add up. Empty when all is well. */
std::vector<std::string> mismatches(const Country &);
} // namespace commcap
