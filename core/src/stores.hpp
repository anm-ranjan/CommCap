// Where goods lie, and the carts that move them. Only with single households: without them the town has one store, as in the JavaScript rules.
// The totals in s.eco.goods stay the truth for everything that counts the whole town. Here every unit of them has a place.
// A shop sells only what lies in it. Partners and ships get only what lies at the harbour. Everything else is fetched, and that costs cart time.
#pragma once
#include "json.hpp"
#include <functional>
#include <map>
#include <string>
#include <vector>

namespace commcap {
struct State;
struct Who;
struct Household;
/** A building, a kind of building or a firm */
struct Spot {
  std::string kind;
  int lot = -1;
  Spot(const char *k) : kind(k) {}
  Spot(const std::string &k) : kind(k) {}
  Spot(int l) : lot(l) {}
};
/** One good in one shop. want: what its customers ask for in a week. lack: the part they did not get lately, and late: how much of that lay elsewhere in town. */
struct Shelf { double want = 0, lack = 0, late = 0, fill = 1; }; // fill: this week's part. Never saved.
struct Store {
  int lot = -1;
  std::map<std::string, double, std::less<>> goods;
  std::map<std::string, Shelf, std::less<>> shelves; // shops only
  double theft = 0, shut = 0;  // how much is stolen here, 0 to 1, and the part of the shop that has closed, 0 to 0.5. See street.hpp
  std::map<std::string, double, std::less<>> taken; // stolen parts that are not a whole unit yet
};
/** What the carts had to do in a week, so that better roads or a bridge can be tried on it */
struct Haul { double trips = 0, dry = 0, water = 0; }; // loads, minutes on the road, and times at the river
/** Goods that went from one building to another this week. Only for the picture: no rule reads it. */
struct Load { std::string good; int from = -1, to = -1; double n = 0; };
struct Stores {
  std::vector<Store> list;  // by the number of the lot
  double carts = 0;         // capitalist side only: private carts. The communist side sends people from the harbour.
  Haul asked, booked;       // all of last week's work, and what building sites and works have fetched since
  std::vector<Load> loads, next; // the same work, trip by trip
  mutable std::vector<int> near; // -2: not known yet. the shop for each home. Never saved.
  mutable int nearKey = -1;
  static Stores read(const Json &);
  Json write() const;
};
/** Gives every unit a first place. For a new game with households and for a saved one without places. */
void stock(State &);
/** What lies in a place. Without places: all there is. */
double stocked(const State &, const std::string &good, const Spot &);
// make() and use() call these
void land(State &, const std::string &good, double n, const Spot &);
/** Takes goods from the nearest places first and books the carts. Without a place: from the fullest stores. */
void fetch(State &, const std::string &good, double n, const Spot *near, bool owed = false); // owed: it is for the partner it was promised to
/** What signed deals still take with the next ship. It stays on the quay until then. */
double promised(const State &, const std::string &good);

/** The week's customers of every shop. weight: how much of the total each household wants */
void customers(State &, const std::string &good, double total, const std::function<double(const Who &)> &weight);
/** The carts of the week: most of them for bread if it needs them, the rest in fair shares */
void haul(State &);
/** The shops sell what they have. staff: how much of the work there gets done. Returns the units sold. */
double counter(State &, const std::string &good, double staff = 1);
/** The part of what it wanted that a household found in its shop this week */
double filled(const State &, const Household &, const std::string &good);
/** Goods that disappear from a shop. No more than it has. */
void rob(State &, Store &, const std::string &good, double n);
/** The shop where a household buys. -1: there is none */
int shopOf(const State &, const Household &);
const Shelf *shelfOf(const State &, const Household &, const std::string &good);

/** Carts on the road this week */
double carts(const State &);
/** The work of the carts against their time. Above 1 something stays where it is. */
double cartStrain(const State &);
/** For trying things out: what is late now shrinks as far as the change frees the carts */
void relieve(State &, double before);
std::vector<std::string> misplacedGoods(const State &);
} // namespace commcap
