// Every good and every factory as one row. A new good is a row here, and a new factory another one.
// Special trouble, such as coal dust that makes dockers ill, stays in code.
#pragma once
#include <array>
#include <string>
#include <vector>

namespace commcap {
struct State;
struct Good {
  const char *id, *name;
  const char *maker;           // the firm that makes it for the world, and is paid for it. Empty: the world does not buy it here
  double base, norm;           // the usual world price, and a normal week's output
  double open, heat;           // price on the open market, and how much each unit drives it up. 0: not for sale there
  bool world;                  // its open price follows the world price of the day
  double store;                // finished goods: how many of them a town can own. 0: no factory good
  double offer;                // what a partner takes each month. 0: partners do not ask for it
  std::array<double, 3> loads; // how much a partner can ship each month: small, medium, large
  double home, homeUp;         // share of what families spend on factory goods, and how it changes as life gets better
  double yard, reserve;        // price from the town's yard, and what is kept there for building sites
  double load;                 // units on one cart
  bool shops;                  // people buy it in the shops of their neighbourhood
};
extern const std::vector<Good> GOODS;
const Good *findGood(const std::string &id);
/** The row of a good that must exist */
const Good &goodOf(const std::string &id);

struct Industry {
  const char *id, *name, *firm, *good;
  int jobs;
  double wage, rate;           // rate: units one worker makes in a week
  const char *uses;            // a good it needs. Empty: none
  double each;                 // how much of it one worker uses in a week
  double trained;              // share of its people who need a trade
  bool skilled;                // nothing runs without trained fitters
  std::array<const char *, 2> at; // districts, the best first
};
extern const std::vector<Industry> INDUSTRIES;
const Industry *findIndustry(const std::string &id);

/** Gives an older game an entry for every good and factory that has come since */
void complete(State &);
} // namespace commcap
