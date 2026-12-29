// Public works: what can be built, where, what it costs, and what it changes. Also wear and accidents. From js/rules.js.
#pragma once
#include "state.hpp"

namespace commcap {
struct Plan {
  const char *id, *name;
  double cost, timber, bricks, machines, weeks;
  bool where;  // the player chooses the district
  bool once;   // stands only once, or only while it is needed. The others need a lot.
  int grow;    // floors that can be added when the land is full
  double needs(const std::string &good) const { return good == "timber" ? timber : good == "bricks" ? bricks : good == "machines" ? machines : 0; }
};
struct Bid { const char *id; double cost, pace, quality, home; }; // home: the part of the money that stays in town
const Plan *findPlan(const std::string &id);
const Bid *findBid(const std::string &id);
/** Harbour, Old Town, Quarry Hill. Empty when there is no such district. */
std::string districtName(const std::string &id);

/** Where a project would go. lot: -1 for works without a lot of their own. */
struct Site { int lot = -1; };
std::optional<Site> site(const State &, const Plan &, const std::string &district);
bool taller(const State &, const Plan &, const std::string &district);
/** Why a project cannot start now, or nothing */
std::optional<std::string> block(const State &, const Plan &, const std::string &district);
double price(const State &, const Plan &, const Bid &, const std::string &district);
/** What a finished project changes */
void finished(State &, const Plan &, const std::string &district, int lot);
/** What open building sites still have to take from the yard */
double needed(const State &, const std::string &good);
/** Homes in the whole town, and how much room is left, 0 to 1 */
double homes(const State &);
double homes(const State &, const std::string &district);
double room(const State &);
// Once a week. keep: how much of the upkeep was paid
void works(State &);
/** One week of the youth and family centres: staff are paid, and a new centre becomes known. part: of the wages that the town can pay */
void centres(State &, double part);
/** What the centre of a district has reached, 0 to 1. After half a year it is fully known. */
double centre(const State &, const std::string &district);
/** How many tram lines run to new land */
int lines(const State &);
void accidents(State &, double keep);
} // namespace commcap
