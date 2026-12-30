// What grain and timber cost in a town that is not alone. A town without this part follows world prices only, as before.
// Grain gets dearer when the stores run low. Timber lies in a pile of its own, apart from the yard of the town, and people fell more when it is dear.
#pragma once
#include "json.hpp"
#include <optional>
#include <string>

namespace commcap {
struct State;
struct Local {
  double grain = 1;    // against the usual price
  double timber = 126; // crowns for one load
  double pile = 0;     // timber for sale, in whole loads
  double woods = 0;    // how much can be felled in a week at the most
  double fields = 1;   // the harvest against that of an ordinary town
  bool sea = true;     // whether ships come here
  double rest = 0;     // a part of a load that is not felled yet
  double send = 0;     // communist side: grain you have ordered to the other town each week
  double carts = 0;    // how much grain the way can carry in a week, as link() found it last. 0: there is no way.
  double parcel = 0;   // grain that has left and has not arrived yet
  double felled = 0, sold = 0, got = 0, sent = 0; // the pile is what was felled and got, without what was sold and sent
  static Local read(const Json &);
  Json write() const;
};
/** What everybody in town eats in a week */
double mouths(const State &);
/** One week of felling, and prices a step closer to what the stores say. Does nothing in a town that is alone. */
void localWeek(State &);
/** Communist side: how much grain this town sends every week. Says why not when that is impossible. */
std::optional<std::string> orderGrain(State &, double n);
/** Loads the ordered grain, before the shops open. When there is less, everything goes, and the town is told. */
void loadGrain(State &);
/** Whoever owns the pile and is paid for it */
const char *seller(const State &);
/** Whether builders can get timber for a house: from the pile, or from the yard if there is enough for the town's own sites, too */
bool timberFor(const State &, double n, double yard);
/** Takes it, and whoever builds pays for it. payer: empty when the town builds. */
void takeTimber(State &, double n, int lot, const char *payer);
} // namespace commcap
