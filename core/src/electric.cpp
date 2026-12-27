#include "electric.hpp"
#include <algorithm>

namespace commcap {
double watts(const State &s, const Firm &f) { return s.lot(f.lot)->on ? HALL_WATTS * f.size : 0; }
double millWatts(const State &s) { return (LOOM_WATTS * s.mill.level * s.mill.jobs) / 82; }
double factoryWatts(const State &s) {
  double t = millWatts(s);
  for (const auto &f : s.firms) t += watts(s, f);
  return t;
}
double gridShare(const State &s, double homes) { return std::min(1.0, (s.facts.power * POWER) / std::max(1.0, homes + factoryWatts(s))); }
double gridShare(const State &s) {
  const Json *life = s.rest.find("life"), *all = life ? life->find("all") : nullptr, *x = all ? all->find("appliances") : nullptr;
  return gridShare(s, x ? x->number() : 0);
}
double powered(const State &s) { return 0.85 + 0.3 * gridShare(s); }
} // namespace commcap
