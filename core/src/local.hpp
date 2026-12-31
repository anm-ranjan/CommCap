// What grain and timber cost in a town that is not alone. A town without this part follows world prices only, as before.
// Grain gets dearer when the stores run low. Timber lies in a pile of its own, apart from the yard of the town, and people fell more when it is dear.
#pragma once
#include "json.hpp"
#include <optional>
#include <string>

namespace commcap {
struct State;
/** What a vote and the opponent need to know about the other town under the same government. n is 0 when there is none. */
struct Voters { double n = 0, support = 0, flow = 0, owed = 0; }; // flow and owed: what a week leaves in the treasury, and what building sites still need
struct Local {
  double grain = 1;    // against the usual price
  double timber = 126; // crowns for one load
  double pile = 0;     // timber for sale, in whole loads
  double fields = 1;   // the harvest against that of an ordinary town
  bool sea = true;     // whether ships come here
  bool seat = true;    // the treasury of the country lies here, and interest is paid here
  Voters voters;       // in the other town
  double nation = -1;  // trust in the whole country as the week began. Below 0: this town is all there is.
  double rest = 0;     // a part of a load that is not felled yet
  double order = 0;    // inland: the cloth its shops ask the port for each week
  double cloth = 8;    // inland: what a piece of cloth cost its shops last, with the way
  double asked = 0;    // port: cloth from the own mill that the inland shops want each week
  double crossed = 0;  // goods that came or went on the way last week, in cartloads. The carters of an inland town live from them.
  double sendCloth = 0, bales = 0; // communist side: the same as send and parcel, for cloth
  double send = 0;     // communist side: grain you have ordered to the other town each week
  double carts = 0;    // how much grain the way can carry in a week, as link() found it last. 0: there is no way.
  double deal = 0;     // inland: the size of a grain deal that the port has signed. It counts for both towns.
  double reach = 0;    // inland: how much of the deal the way lets through, 0 to 1
  double parcel = 0;   // grain that has left and has not arrived yet
  double felled = 0, sold = 0, got = 0, sent = 0; // the pile is what was felled and got, without what was sold and sent
  static Local read(const Json &);
  Json write() const;
};
constexpr double SAWN = 1.5;      // loads one worker of the sawmill makes in a week
/** How many pieces of cloth can travel in a week when so much grain can. Boats are pulled up the river when there is no road. */
inline double clothCarts(double grain) { return grain > 100 ? 540 : 200; }
/** What the carters of an inland town earn from, counted like ships at the harbour */
double freight(const State &);
/** What everybody in town eats in a week */
double mouths(const State &);
/** How many weeks of bread no merchant takes away. In a drought they see it coming and keep more. */
double kept(const State &);
/** One week of felling, and prices a step closer to what the stores say. Does nothing in a town that is alone. */
void localWeek(State &);
/** A town up the river: no ships, a sawmill in place of the weaving mill, and a carters' yard in place of the harbour */
bool inland(const State &);
/** An inland town that is only reached by the old track and the river */
bool remote(const State &);
/** Timber from the sawmill goes on the pile */
void stack(State &, double n);
/** Communist side: how much grain or cloth this town sends every week. Says why not when that is impossible. */
std::optional<std::string> orderGoods(State &, const std::string &good, double n);
/** Loads what was ordered, before the shops open. When there is less, everything goes, and the town is told. */
void loadGoods(State &);
/** Whoever owns the pile and is paid for it */
const char *seller(const State &);
/** Whether builders can get timber for a house: from the pile, or from the yard if there is enough for the town's own sites, too */
bool timberFor(const State &, double n, double yard);
/** Takes it, and whoever builds pays for it. payer: empty when the town builds. */
void takeTimber(State &, double n, int lot, const char *payer);
} // namespace commcap
