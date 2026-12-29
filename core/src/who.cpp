#include "who.hpp"
#include "ledger.hpp"
#include "people.hpp"
#include <algorithm>
#include <numeric>

namespace commcap {
const char *district(const State &s, const Household &h) {
  if (h.home >= 0) return s.lot(h.home)->d.c_str();
  return h.camp.empty() ? h.kind->home : h.camp.c_str();
}
Who whoIs(const State &s, const Group &g) {
  const Profile &p = profile(g.id);
  return {&p, p.home, static_cast<double>(g.n), static_cast<double>(g.out), eats(g), s.eco.money.at(g.id), kidsOf(g), nullptr};
}
/** Whoever lives with family eats at its table, and the family pays */
Who whoIs(const State &s, const Household &h) {
  const Profile &p = *h.kind;
  const int kids = static_cast<int>(h.kids.size());
  return {&p, district(s, h), 1, h.job == Job::Idle ? 1.0 : 0.0, (h.with ? 0 : 1) + (h.guest ? 1 : 0) + 0.25 * (kids - p.large), h.savings, kids, &h};
}
std::vector<Who> everybody(const State &s) {
  std::vector<Who> out;
  out.reserve(s.houses ? s.houses->list.size() : s.groups.size());
  if (s.houses) for (const auto &h : s.houses->list) out.push_back(whoIs(s, h));
  else for (const auto &g : s.groups) out.push_back(whoIs(s, g));
  return out;
}
std::vector<Household *> members(State &s, const std::string &group) {
  std::vector<Household *> out;
  const Profile *kind = &profile(group);
  out.reserve(80);
  for (auto &h : s.houses->list) if (h.kind == kind) out.push_back(&h);
  return out;
}

namespace {
void share(State &s, const std::vector<Household *> &list, double sum, const std::vector<double> &weight) {
  if (list.empty() || sum == 0) return;
  const double all = std::accumulate(weight.begin(), weight.end(), 0.0), want = std::abs(sum);
  // Rounding down the running total gives whole crowns that add up. Where it starts is chance, so that nobody gains by a low number.
  const size_t n = list.size(), at = static_cast<size_t>(floorInt(next(s.houses->rng) * static_cast<double>(n)));
  double run = 0, given = 0, left = 0;
  for (size_t i = 0; i < n; i++) {
    Household &h = *list[(at + i) % n];
    run += all > 0 ? weight[(at + i) % n] : 1;
    const double to = i + 1 == n ? want : std::min(want, std::floor(want * run / (all > 0 ? all : static_cast<double>(n)))), x = to - given;
    given = to;
    if (sum > 0) { h.savings += x; continue; }
    const double can = std::min(x, h.savings);
    h.savings -= can;
    left += x - can;
  }
  // What some could not pay is paid by neighbours who still have money
  for (size_t i = 0; left > 0 && i < n; i++) {
    Household &h = *list[(at + i) % n];
    const double can = std::min(left, std::max(std::ceil(left / static_cast<double>(n - i)), 1.0)), x = std::min(can, h.savings);
    h.savings -= x;
    left -= x;
  }
  for (size_t i = 0; left > 0 && i < n; i++) {
    const double x = std::min(left, list[i]->savings);
    list[i]->savings -= x;
    left -= x;
  }
}
} // namespace
void spread(State &s, const std::string &group, double sum, const std::vector<double> &weight) { share(s, members(s, group), sum, weight); }
void spread(State &s, const std::string &group, double sum, By by, const std::string &firm) {
  const auto list = members(s, group);
  std::vector<double> weight(list.size(), 1);
  const auto fill = [&](const auto &f) { bool any = false; for (size_t i = 0; i < list.size(); i++) any = (weight[i] = f(*list[i])) > 0 || any; return any; };
  if (by == By::Savings) fill([](const Household &h) { return h.savings; });
  else if (by != By::Each) {
    const Job job = by == By::Own ? Job::Own : by == By::Factory ? Job::Factory : by == By::Service ? Job::Service : by == By::Other ? Job::Other : Job::Idle;
    const bool found = (by == By::Factory && fill([&](const Household &h) { return h.job == job && h.work == firm ? 1.0 : 0.0; })) || fill([&](const Household &h) { return h.job == job ? 1.0 : 0.0; });
    // Hired this week: the households change their work when the week ends
    if (!found && !fill([](const Household &h) { return h.job == Job::Idle ? 1.0 : 0.0; })) fill([](const Household &) { return 1.0; });
  }
  share(s, list, sum, weight);
}
double collect(State &s, const std::string &to, const std::function<double(const Who &)> &bill, const char *why, const char *without) {
  double all = 0;
  for (const auto &g : s.groups) {
    if (g.id == without) continue;
    if (!s.houses) { const Who w = whoIs(s, g); all += pay(s, g.id, to, std::min(w.money, bill(w)), why); continue; }
    const auto list = members(s, g.id);
    std::vector<double> bills;
    for (const Household *h : list) bills.push_back(clamp(bill(whoIs(s, *h)), 0, h->savings));
    const double sum = std::accumulate(bills.begin(), bills.end(), 0.0);
    all += pay(s, g.id, to, std::min(sum, s.eco.money.at(g.id)), why, bills);
  }
  return all;
}

void average(State &s) {
  if (!s.houses) return;
  for (auto &g : s.groups) {
    double trust = 0, mood = 0, level = 0;
    int n = 0;
    const Profile *kind = &profile(g.id);
    for (const auto &h : s.houses->list) if (h.kind == kind) trust += h.trust, mood += h.mood, level += h.level, n++;
    if (!n) continue;
    g.trust = trust / n, g.mood = mood / n;
    s.facts.standing[g.id] = level / n;
  }
}
void sway(State &s, Group &g, double v) {
  if (!s.houses) { g.trust = clamp(g.trust + v, 0, 100); return; }
  double all = 0;
  int n = 0;
  const Profile *kind = &profile(g.id);
  for (auto &h : s.houses->list) if (h.kind == kind) h.trust = fine(clamp(h.trust + v, 0, 100)), all += h.trust, n++;
  if (n) g.trust = all / n;
}
void swayDistrict(State &s, const std::string &d, double inside, double outside) {
  if (!s.houses) { for (auto &g : s.groups) sway(s, g, d.empty() || d == profile(g.id).home ? inside : outside); return; }
  for (auto &h : s.houses->list) h.trust = fine(clamp(h.trust + (d.empty() || d == district(s, h) ? inside : outside), 0, 100));
  average(s);
}
void forgive(State &s) {
  if (s.houses) for (auto &h : s.houses->list) h.trust = fine(h.trust + (50 - h.trust) * 0.5);
  else for (auto &g : s.groups) g.trust = g.trust + (50 - g.trust) * 0.5;
  average(s);
  for (auto &g : s.groups) g.was = g.trust;
}
} // namespace commcap
