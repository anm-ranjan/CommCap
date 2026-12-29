#include "allot.hpp"
#include "profile.hpp"
#include "site.hpp"
#include <algorithm>
#include <map>

namespace commcap {
namespace {
constexpr double LOYAL = 0.12; // the part of all households that counts as well connected, officials included
constexpr double CLOSE = 2, KEEPS = 12; // minutes to the centre that count as near, and the trust that such a home is worth in the ranking
constexpr int MOVES = 2;       // changes in a month
constexpr double GAIN = 1.5;   // minutes nearer that are worth the trouble
/** Everybody in a home of the state, the nearest to the centre first */
std::vector<std::pair<double, const Household *>> byPlace(const State &s) {
  std::vector<std::pair<double, const Household *>> out;
  std::vector<double> far(s.lots.size(), -1);
  for (const auto &h : s.houses->list) if (h.home >= 0 && !h.care) { double &x = far[h.home]; if (x < 0) x = toCentre(s, h.home); out.emplace_back(x, &h); }
  std::stable_sort(out.begin(), out.end(), [](const auto &a, const auto &b) { return a.first < b.first; });
  return out;
}
} // namespace

Allot allotment(const State &s) { return s.plan() && s.houses && s.map ? static_cast<Allot>(static_cast<int>(clamp(s.facts.rule("allot"), 0, 2))) : ByWork; }
std::set<int> favoured(const State &s) {
  std::vector<const Household *> list;
  std::set<int> out;
  for (const auto &h : s.houses->list) if (h.kind->owner()) out.insert(h.id); else if (!h.care) list.push_back(&h);
  std::map<int, double> rank; // whoever has a home near the centre keeps it, unless trust falls a lot
  for (const Household *h : list) rank[h->id] = h->trust + (h->home >= 0 && toCentre(s, h->home) <= CLOSE ? KEEPS : 0);
  std::stable_sort(list.begin(), list.end(), [&](const Household *a, const Household *b) { return rank.at(a->id) > rank.at(b->id); });
  const size_t many = static_cast<size_t>(static_cast<double>(s.houses->list.size()) * LOYAL);
  for (size_t i = 0; i < list.size() && out.size() < many; i++) out.insert(list[i]->id);
  return out;
}
double favours(const State &s) {
  if (allotment(s) != ByFavour) return 0;
  const auto who = favoured(s);
  const auto list = byPlace(s);
  const size_t near = list.size() / 5;
  if (!near || who.empty()) return 0;
  double in = 0, all = 0;
  for (size_t i = 0; i < list.size(); i++) if (who.count(list[i].second->id)) all++, in += i < near;
  const double fair = static_cast<double>(near) / static_cast<double>(list.size());
  return all == 0 ? 0 : clamp((in / all - fair) / (1 - fair), 0, 1);
}
void favourHomes(State &s) {
  const auto who = favoured(s);
  const auto list = byPlace(s);
  int moves = 0;
  size_t near = 0;
  std::vector<size_t> order; // officials first, then the loyal, whoever lives furthest out before the others
  for (const bool official : {true, false}) for (size_t i = list.size(); i-- > 0;) if (who.count(list[i].second->id) && list[i].second->kind->owner() == official) order.push_back(i);
  for (const size_t i : order) {
    if (moves >= MOVES) break;
    while (near < i && who.count(list[near].second->id)) near++;
    if (near >= i || list[i].first - list[near].first < GAIN) continue;
    std::swap(const_cast<Household *>(list[i].second)->home, const_cast<Household *>(list[near].second)->home);
    near++, moves++;
  }
}
} // namespace commcap
