#include "roads.hpp"
#include "state.hpp"
#include <algorithm>
#include <climits>

namespace commcap {
namespace {
constexpr double WALK = 25, TRAM = 100;    // steps in a minute
constexpr double STOP = 1;                 // minutes to wait for a tram, which comes often
constexpr double FERRY = 20, FERRIES = 10; // minutes at the river with one ferry, and with two
}

Map Map::read(const Json &j) {
  Map m;
  for (const auto &r : j.at("roads").items) {
    const auto v = r.integers();
    const int id = static_cast<int>(m.roads.size());
    if (v.size() != 3 || v[0] >= std::max(id, 1) || v[0] < 0) throw std::runtime_error("the map has a road without a beginning");
    m.roads.push_back({v[0], v[1], v[2]});
  }
  for (const auto &l : j.at("lots").items) {
    const auto v = l.integers();
    if (v.size() != 2 || v[0] < 0 || v[0] >= static_cast<int>(m.roads.size())) throw std::runtime_error("the map has a lot without a road");
    m.lots.push_back({v[0], v[1]});
  }
  if (const Json *all = j.find("lines")) for (const auto &line : all->members) for (const auto &part : line.second.items) {
    const auto v = part.integers();
    if (v.size() != 2 || v[0] < 2 || v[0] >= static_cast<int>(m.roads.size())) throw std::runtime_error("the map has a tram line without a road");
    m.rails.push_back({line.first, v[0], v[1]});
  }
  const auto river = j.at("river").integers();
  m.bank0 = river.at(0), m.bank1 = river.at(1);
  return m;
}
Way wayBetween(const Map &m, int lotA, int lotB) { return wayBetween(m, m.lots.at(lotA), m.lots.at(lotB)); }
Way wayBetween(const Map &m, Map::Spot a, Map::Spot b) {
  Way w;
  const auto go = [&](int road, int from, int to) {
    if (from > to) std::swap(from, to);
    w.steps += to - from;
    if (road < 2) w.main += to - from;
    else for (const auto &r : m.rails) if (r.road == road && from < r.to) w.line[r.d] += std::min(to, r.to) - from;
    if (road == 1 && from <= m.bank0 && to >= m.bank1) w.water = m.bank1 - m.bank0;
  };
  // A road always has a higher number than the one it leaves, so the higher of the two walks towards the other
  while (a.road != b.road) {
    auto &x = a.road > b.road ? a : b;
    go(x.road, 0, x.at);
    x = {m.roads[x.road].parent, m.roads[x.road].from};
  }
  go(a.road, a.at, b.at);
  return w;
}
static double foot(const State &s, const Way &w) {
  const bool ferry = w.water && !s.facts.linked();
  return (w.steps - (ferry ? w.water : 0)) / WALK + (ferry ? s.facts.ferry2 ? FERRIES : FERRY : 0);
}
static double take(const State &s, const Way &w) {
  double way = foot(s, w);
  if (s.facts.tram && s.facts.linked()) way = std::min(way, (w.steps - w.main) / WALK + w.main / TRAM + STOP);
  for (const auto &[d, n] : w.line) if (s.facts.line(d)) way -= std::max(0.0, n / WALK - n / TRAM - STOP); // it does not cross the river, so it runs without the bridge, too
  return way;
}
double onFoot(const State &s, int lotA, int lotB) { return foot(s, wayBetween(*s.map, lotA, lotB)); }
double minutes(const State &s, int lotA, int lotB) { return take(s, wayBetween(*s.map, lotA, lotB)); }
double minutesTo(const State &s, int lot, Map::Spot to) { return take(s, wayBetween(*s.map, s.map->lots.at(lot), to)); }
} // namespace commcap
