// Mayors: they govern one town of a country for the player, with a budget and within limits. The design is in docs/mayors.md.
// They use the remedies that the player sees and the same act(). Taxes, laws, deals, loans and the road stay with the player.
#pragma once
#include "json.hpp"
#include <array>
#include <map>
#include <optional>
#include <string>
#include <vector>

namespace commcap {
struct Country;
struct State;
struct Applicant { int id = 0, stars = 1; std::string name; };
/** Works that a mayor has announced. They begin in the week 'due' unless the player stops them. */
struct Proposal { int id = 0, due = 0; std::string plan, d, group, need, text; double cost = 0; };
struct Mayor {
  Applicant who;
  int since = 0;
  double budget = 0, fund = 0, runs = 0; // crowns a week, what is saved up, and the weekly cost of settings this mayor has changed
  std::string wish;                      // the need the player wants first
  std::vector<Proposal> plans;
  std::map<std::string, int> off;        // what the player has decided: left alone until this week
  Json plea;                             // what only the player can do for this town: { w, need, group, text, go }
  Json done = Json::array();             // the last decisions: { w, text, cost }
};
struct Office {
  std::vector<Applicant> pool;
  int renewed = 0, level = 0, fell = -99; // level: 1 below 40%, 2 below 20%
  std::optional<Mayor> mayor;
  std::vector<int> past;                  // support every four weeks, for half a year
  Json alert;                             // the last warning: { w, kind, here, need, group }
};
struct Mayors {
  int32_t rng = 1; // dice of their own, so that a country without mayors plays as before
  int wins = 0, ids = 0;
  std::array<Office, 2> town;
  static Mayors read(const Json &);
  Json write() const;
};
/** What a mayor with so many stars costs each week after so many re-elections */
double salary(int stars, int wins);
/** Finds people who want the office, when nobody has applied yet or the list is old */
void applicants(Country &, int town);
/** One week of both mayors, after the towns have had theirs */
void mayorsWeek(Country &);
/** hire, fire, budget, veto, wish */
std::optional<std::string> actMayor(Country &, int town, const Json &action);
/** The player has decided something in the town, and the mayor respects it */
void respect(Country &, int town, const Json &action);
/** The player has won again */
void reelected(Country &);
} // namespace commcap
