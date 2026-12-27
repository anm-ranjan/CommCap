// Money, goods, credit and prices, as the state remembers them
#pragma once
#include "json.hpp"
#include <map>
#include <optional>
#include <string>
#include <vector>

namespace commcap {
using Numbers = std::map<std::string, double, std::less<>>; // found by plain text, without building a string
/** The same in the order the entries were made, where that order decides what is said first */
struct Ordered : std::vector<std::pair<std::string, double>> {
  using vector::operator[];
  const_iterator find(const std::string &k) const { auto i = begin(); while (i != end() && i->first != k) ++i; return i; }
  iterator find(const std::string &k) { auto i = begin(); while (i != end() && i->first != k) ++i; return i; }
  double &operator[](const std::string &k) {
    for (auto &x : *this) if (x.first == k) return x.second;
    emplace_back(k, 0);
    return back().second;
  }
};
/** The town bank of the capitalist side */
struct Bank {
  double credit = 0, mood = 50, land = 1, held = 0, saved = 0, lend = 0; // held: the share it really keeps back
  int bust = 0;                 // weeks of crisis left
  double hit = 0;               // how hard the last crisis was. 0: there was none
  std::optional<bool> pulled;   // the last run began because you braked too hard
  std::vector<double> history;
};
struct Suit { int w = 0; double p = 0; }; // the week of the verdict, and the chance to win
struct Condition { std::string k, plan, d; std::optional<double> max, min; double n = 0; Json raw; static Condition read(const Json &); };
struct Part { double a = 0; std::optional<Condition> c; Json raw; };
struct Loan {
  std::string who;
  double left = 0, first = 0, rate = 0, weeks = 0;
  int start = 0, next = 0;
  std::vector<Part> open;       // money that is still to come
  std::vector<Condition> kept;  // promises that hold as long as the loan
  bool broke = false;
  Json raw;
};
/** The world price of one product: d is 1 in ordinary times */
struct WorldPrice { std::string good; double d = 1; int bust = 0, boom = 0; std::vector<double> history; };
struct Order { std::string g; int n = 0, w = 0; };
/** cap: the highest tariff you promised. left: ships that are still to come */
struct Deal { std::string who, good, give, offer; double amount = 0, size = 0, price = 0, left = 0; std::optional<double> cap; std::optional<int> ship; Json raw; };

struct Economy {
  Numbers money, goods, made, used, own, flows, told, heat, quote, depend, home, trust, burnt, taken; // taken: weeks a partner still trades with the rival port
  Ordered shut;                                      // harbours that are closed to you, and the weeks left
  std::optional<double> fx; // foreign money, communist side only
  double world = 1, aid = 0, workLeft = 0, buildJobs = 0, buildPace = 1, credit = 60, missed = 0;
  int frozen = 0, lastAsk = -99;
  std::vector<Loan> loans;
  std::vector<WorldPrice> prices;
  std::vector<Order> orders;
  std::vector<Deal> deals;
  std::optional<double> promised;            // the cloth tariff you may not exceed
  std::map<std::string, std::string> wants;  // what each partner looks for
  std::map<std::string, bool> sell;
  std::vector<std::pair<std::string, std::vector<std::string>>> sells; // what each partner sells
  std::map<std::string, std::vector<std::string>> likes;
  std::vector<std::pair<std::string, double>> walls; // their tariffs on your goods
  Json ask;                // the question that is open now, or null
  Json asks;               // when each question may come again, and what it is about
  Json todo;               // what an answer has set going, or null
  bool hadTodo = false;    // old states lack the field until the first time
  bool dept = false, stalls = false;
  // capitalist side only
  std::optional<Bank> bank;
  double mono = 0;         // the share of the shops that Belmonte Stores holds
  int law = 0, sued = -99;
  std::optional<Suit> suit;
  double servJobs = 0, servHands = 0;

  static Economy read(const Json &state);
  void write(Json &state) const;
};
} // namespace commcap
