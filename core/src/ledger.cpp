#include "ledger.hpp"
#include "goods.hpp"
#include <algorithm>
#include <cstring>

namespace commcap {
/** The part of a payment that has to be made in foreign money */
static double foreign(const char *why) {
  static const std::pair<const char *, double> PARTS[] = {{"Upkeep", 0.4}, {"Bricks sold abroad", 0.75}, {"Repairs", 0.5}, {"Clinics", 0.5}, {"Primary schools", 0.4}, {"State factories", 0.5}, {"Inspections", 0}, {"Harbour", 0.2}};
  if (why) for (const auto &p : PARTS) if (!std::strcmp(p.first, why)) return p.second;
  return 1;
}
static bool isGroup(const State &s, const std::string &k) { return std::any_of(s.groups.begin(), s.groups.end(), [&](const Group &g) { return g.id == k; }); }
/** Changes the purses of the town, and says how much moved */
static double transfer(State &s, const std::string &from, const std::string &to, double amount, const char *why) {
  Economy &e = s.eco;
  const double a = jsRound(amount);
  if (!(a > 0)) return 0;
  e.money.at(from) -= a;
  e.money.at(to) += a;
  if (e.fx) {
    if (from == "abroad") *e.fx += jsRound(a * foreign(why));
    else if (to == "abroad" && (from == "state" || from == "build")) *e.fx -= jsRound(a * (from == "build" ? 0.35 : foreign(why)));
  }
  if (why && (from == "state" || to == "state")) e.flows[why] += to == "state" ? a : -a;
  return a;
}
double pay(State &s, const std::string &from, const std::string &to, double amount, const char *why, By by) {
  const double a = transfer(s, from, to, amount, why);
  if (!s.houses || a == 0) return a;
  if (isGroup(s, from)) spread(s, from, -a, by, to);
  if (isGroup(s, to)) spread(s, to, a, by, from);
  return a;
}
double pay(State &s, const std::string &from, const std::string &to, double amount, const char *why, const std::vector<double> &weight) {
  const double a = transfer(s, from, to, amount, why);
  if (!s.houses || a == 0) return a;
  if (isGroup(s, from)) spread(s, from, -a, weight);
  else if (isGroup(s, to)) spread(s, to, a, weight);
  return a;
}
void make(State &s, const std::string &g, double n, const Spot &at) { s.eco.goods.at(g) += n; s.eco.made.at(g) += n; land(s, g, n, at); }
static double take(State &s, const std::string &g, double n, const Spot *near, bool owed = false) {
  double &have = s.eco.goods.at(g);
  const double k = std::min(n, have);
  have -= k;
  s.eco.used.at(g) += k;
  fetch(s, g, k, near, owed);
  return k;
}
double use(State &s, const std::string &g, double n) { return take(s, g, n, nullptr); }
double use(State &s, const std::string &g, double n, const Spot &near, bool owed) { return take(s, g, n, &near, owed); }
void tell(State &s, const std::string &key, const std::string &text, const std::string &tone, std::optional<std::string> id, int gap) {
  double &last = s.eco.told[key];
  if (last != 0 && s.week - last < gap) return;
  last = s.week;
  say(s, text, tone, std::move(id));
}
void like(State &s, const std::vector<std::string> &ids, double v) {
  for (auto &g : s.groups) if (ids.empty() || std::find(ids.begin(), ids.end(), g.id) != ids.end()) sway(s, g, v);
}
std::string thousands(double v) {
  std::string t = std::to_string(static_cast<long long>(v));
  for (int i = static_cast<int>(t.size()) - 3; i > (v < 0 ? 1 : 0); i -= 3) t.insert(i, ",");
  return t;
}
const char *goodName(const std::string &g) { return goodOf(g).name; }
} // namespace commcap
