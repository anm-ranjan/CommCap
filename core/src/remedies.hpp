// What the player can do about each need, and how much it would help. Every number comes from trying the change on a copy of the town.
// From remedies() in js/rules.js and the parts of it in planned.js, capital.js, learning.js and wants.js.
#pragma once
#include "state.hpp"
#include "works.hpp"

namespace commcap {
struct Remedy {
  std::string id, text;
  std::vector<std::string> go;    // the screen that offers it: tab, setting, district
  double gain = 0;                // whole points of mood
  bool later = false;             // it helps, but not at once
  std::string note;               // the same, with a word about how
  bool busy = false;              // work on it is under way
  std::optional<std::string> no;  // why it cannot be done now
  Json write() const;
};
/** The best remedies for one group, what can be done now first. only: for one need. */
std::vector<Remedy> remedies(State &, const Group &, const std::string &only = "");
/** The same for one household */
std::vector<Remedy> remedies(State &, const Household &, const std::string &only = "");
/** How much a finished project would lift the mood of a group, in whole points */
/** The same for every group at once, and not rounded */
std::vector<double> lifts(State &, const Plan &, const std::string &district);
double previewGain(State &, const Group &, const Plan &, const std::string &district);
} // namespace commcap
