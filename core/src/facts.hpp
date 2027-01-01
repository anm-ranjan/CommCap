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
  Numbers centre;    // weeks since each youth and family centre opened, up to a year
  Numbers lines;     // 1 for each district whose new land has a tram line
  double townJobs = 0; // people in public works, paid by the town
  std::vector<std::pair<std::string, double>> shift; // in the order of the state firms
  std::optional<Strike> strike;
  bool open = false, ferry2 = false, tram = false, clean = false, paved = false, dredged = false, broke = false;
  bool counted = false, driven = false; // whether broke and drive are known: they are, from the first week on
  double bridgeShut = 0, bridgeCond = 100, bridgeQuality = 1, thin = 0, doctors = 0, part = 1, fever = 0, ward = 0, roads = 0, roadShut = 0, power = 0, turbines = 0;
  double quarantine = 0, dump = 0, drought = 0, water = 0, raid = 0, pits = 0;
  double lamps = 0; // homes that wanted electric power last week. The JSON keeps it with all other wishes, in life.all. // weeks that are left
  double rivalLife = 44; // how good life is in the rival port
  double ship = 1, ware = 1, own = 0, leaf = 0, drive = 0, sold = 0;
  double priceCloth = 0, priceFood = 0, priceOwnFood = 0;
  Numbers wage, policy;
  // the communist side
  Ordered wear; // in the order the firms opened, because the opponent repairs them in this order
  Numbers pay, target, jam, reforms; // jam: weeks a broken machine still stands. reforms: the week of each
  double cold = 0, tired = 0, queueFood = 0, queueCloth = 0;
  bool closed = false;

  bool line(const std::string &d) const { const auto i = lines.find(d); return i != lines.end() && i->second != 0; }
  bool linked() const { return open && !(bridgeShut != 0); }
  double rule(const char *k) const { const auto i = policy.find(k); return i == policy.end() ? 0 : i->second; }
  bool reformed(const char *k) const { const auto i = reforms.find(k); return i != reforms.end() && i->second != 0; }
  static Facts read(const Json &state);
  void write(Json &state) const;
};
} // namespace commcap
