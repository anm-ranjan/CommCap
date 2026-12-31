// What joins two towns. Each town stays a complete State, and this moves families and goods between them once a week. The design is in docs/second-town.md.
// Nothing appears or vanishes: whoever leaves one town arrives in the other in the same week, with purse, children and schooling.
#pragma once
#include "state.hpp"

namespace commcap {
/** How people get from one town to the other. Apart: they do not know each other. Track: a few make the way. Road: the player has paid for it. */
enum class Passage { Apart, Track, Road };
struct Link {
  int32_t rng = 1;                                   // its own dice, so that the towns keep theirs
  int road = 0;                                      // the week the road was finished. 0: there is only the track
  int building = 0;                                  // weeks of work left on the road, 0: nobody builds
  bool apart = false;                                // for comparisons: nobody moves
  std::array<double, 2> due{};                       // parts of a family that have not left yet, by the town they leave
  std::array<int, 2> left{}, homeless{}, jobless{};  // who left each town so far, and how many of them had no home or no work
  std::array<double, 2> grain{}, timber{}, cloth{};  // what each town has sent so far
  Json before, after;                                // both towns in the week the road opened and a year later, for the page. No rule reads them.
  static Link read(const Json &);
  Json write() const;
};
Passage passage(const Link &);
/** How much a household is drawn to the other town, 0 to 1. Better life pulls, and only where there is some room and some work. */
double pull(const State &from, const Household &, const State &to);
/** What it costs to send one unit of grain or one load of timber. Merchants only send what earns more than that. */
double cartage(Passage, bool timber);
/** Capitalist side: a grain deal of the port makes bread cheaper in the inland town, too, as far as the way carries it */
void shareDeal(const Link &, const State &port, State &up);
/** One week of the way between two towns, after both have had their week */
void link(Link &, State &, State &);
} // namespace commcap
