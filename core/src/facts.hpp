// What the town is like this week, as far as the needs ask for it. Read from the state and never written back,
// except for the shifts of state workers, which hands() may tidy up. From js/rules.js, js/planned.js and js/capital.js.
#pragma once
#include "json.hpp"
#include <map>
#include <optional>
#include <string>
#include <vector>

namespace commcap {
using Numbers = std::map<std::string, double>;
struct TeaDeal { std::string who, offer; double size = 0, price = 0; };
struct Strike { std::string at; double left = 0; };
struct Bank { double credit = 0, land = 1, held = 0, saved = 0, bust = 0, hit = 0; };

struct Facts {
  // both sides
  Numbers money, rent, camp, standing;
  std::vector<std::pair<std::string, double>> shift; // in the order of the state firms
  std::optional<Strike> strike;
  std::optional<TeaDeal> tea; // the first tea deal with an open partner
  bool open = false, ferry2 = false, tram = false, clean = false, paved = false, quarantine = false, broke = false;
  double bridgeShut = 0, part = 1, fever = 0, ward = 0, roads = 0, roadShut = 0, power = 0, arrivedBefore = 0, heatTea = 1;
  double ship = 1, ware = 1, own = 0, leaf = 0, drive = 0;
  double priceCloth = 0, priceFood = 0, priceOwnFood = 0;
  double millCap = 0, millShare = 0;
  bool millModern = false;
  Numbers wage, policy;
  // the capitalist side
  Bank bank;
  double mono = 0;
  bool suit = false;
  // the communist side
  Numbers pay, wear, target;
  double cold = 0, tired = 0, queueFood = 0, queueCloth = 0;
  bool closed = false, press = false;
  int reforms = 0; // carried out so far

  bool linked() const { return open && !(bridgeShut != 0); }
  double rule(const char *k) const { const auto i = policy.find(k); return i == policy.end() ? 0 : i->second; }
  static Facts read(const Json &state);
};
} // namespace commcap
