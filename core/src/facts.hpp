// What the town is like this week, as far as the needs ask for it. Building works, decisions and accidents change it.
// Buildings that stand once, the state of the roads, strikes, fever and every setting of the player. From js/rules.js and js/planned.js.
#pragma once
#include "economy.hpp"
#include "json.hpp"
#include <map>
#include <optional>
#include <string>
#include <vector>

namespace commcap {
struct Strike { std::string at; double left = 0; };

struct Facts {
  // both sides
  Numbers rent, camp, standing;
  std::vector<std::pair<std::string, double>> shift; // in the order of the state firms
  std::optional<Strike> strike;
  bool open = false, ferry2 = false, tram = false, clean = false, paved = false, dredged = false, quarantine = false, broke = false;
  double bridgeShut = 0, bridgeCond = 100, bridgeQuality = 1, thin = 0, doctors = 0, part = 1, fever = 0, ward = 0, roads = 0, roadShut = 0, power = 0, arrivedBefore = 0;
  double ship = 1, ware = 1, own = 0, leaf = 0, drive = 0;
  double priceCloth = 0, priceFood = 0, priceOwnFood = 0;
  Numbers wage, policy;
  // the communist side
  Numbers pay, wear, target;
  double cold = 0, tired = 0, queueFood = 0, queueCloth = 0;
  bool closed = false, press = false;
  int reforms = 0; // carried out so far

  bool linked() const { return open && !(bridgeShut != 0); }
  double rule(const char *k) const { const auto i = policy.find(k); return i == policy.end() ? 0 : i->second; }
  static Facts read(const Json &state);
  void write(Json &state) const;
};
} // namespace commcap
