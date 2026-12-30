#include "loans.hpp"
#include "ledger.hpp"
#include "people.hpp"
#include "politics.hpp"
#include "works.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr double LIMIT_DEBT = -8000;
struct Lender { const char *id, *name; std::vector<std::pair<double, double>> sizes; int wait; double weeks; }; // sizes: the sum and its yearly rate
const Lender LENDERS[] = {{"bank", "Meridian Bank", {{15000, 10}, {30000, 13}, {45000, 17}}, 0, 144}, {"bonds", "Town bonds", {{6000, 4}, {12000, 5}}, 6, 144}, {"fund", "World Development Fund", {{24000, 2}, {36000, 3}, {54000, 4.5}}, 10, 240}};
const Lender *lender(const std::string &id) { for (const auto &l : LENDERS) if (id == l.id) return &l; return nullptr; }

bool meets(const State &s, const Condition &c) {
  if (c.k == "build") return count(s, c.plan, c.d) >= c.n;
  const double v = s.facts.rule(c.k.c_str());
  return c.max ? v <= *c.max : v >= *c.min;
}
double give(State &s, Loan &l, double a) {
  double got = 0;
  if (l.who == "bonds") { // your own citizens lend, each by what they have
    double rich = 0;
    for (const auto &g : s.groups) rich += s.eco.money.at(g.id);
    for (const auto &g : s.groups) {
      const double has = s.eco.money.at(g.id);
      got += pay(s, g.id, "state", std::min(has, (a * has) / std::max(1.0, rich)), "Loans", By::Savings);
    }
  } else got = pay(s, "abroad", "state", a, "Loans");
  l.left += got;
  l.first += got;
  return got;
}
double back(State &s, const Loan &l, double a, const char *why) {
  if (l.who != "bonds") return pay(s, "state", "abroad", a, why);
  double t = 0;
  const double n = population(s);
  for (const auto &g : s.groups) t += pay(s, "state", g.id, (a * g.n) / n, why);
  return t;
}
void receive(State &s, Loan &l) {
  Economy &e = s.eco;
  if (l.open.empty() || s.week < l.next) return;
  const Part p = l.open.front();
  if (!p.c || meets(s, *p.c)) {
    const double a = give(s, l, p.a);
    if (p.c) l.kept.push_back(*p.c);
    l.open.erase(l.open.begin());
    l.next = s.week + 12;
    if (l.who != "fund") say(s, std::string(lender(l.who)->name) + ": " + thousands(a) + " has arrived.", "good");
    else say(s, l.open.empty() ? "The fund has paid the last part." : "The fund has paid " + thousands(a) + ". The next part waits for its condition.", "good");
  } else if (s.week == l.next + 72) {
    l.open.clear();
    say(s, "The fund has lost patience. The rest of the loan will not come.", "bad");
    e.credit = std::max(0.0, e.credit - 8);
  }
}
/** A promise to the fund holds as long as the loan does */
void keepWord(State &s, Loan &l) {
  for (const auto &c : l.kept) {
    if (l.broke || c.k == "build" || meets(s, c)) continue;
    l.broke = true;
    l.rate = jsRound((l.rate + 6) * 10) / 10;
    l.open.clear();
    s.eco.credit = std::max(0.0, s.eco.credit - 12);
    say(s, "You broke your promise to the fund. The interest goes up by 6 points, and no more money comes.", "bad");
  }
}
void fallDue(State &s, Loan &l) {
  Economy &e = s.eco;
  if (s.week < l.start || l.left == 0) return;
  const double interest = jsRound((l.left * l.rate) / 100 / YEAR), part = std::min(l.left, jsRound(l.first / l.weeks));
  const bool grace = s.week < l.start + 24;
  if (e.money.at("state") - (interest + (grace ? 0 : part)) < LIMIT_DEBT) {
    l.left += interest;
    e.missed++;
    e.credit = std::max(0.0, e.credit - 1.2);
    if (l.who == "bonds") like(s, {}, -0.6);
    tell(s, "missed", "The town missed a loan payment. If this goes on, the lenders will come to collect.", "bad", {}, 20);
    return;
  }
  back(s, l, interest, "Interest");
  if (!grace) {
    const double paid = back(s, l, part, "Loans paid back");
    l.left -= l.who == "bonds" ? std::min(l.left, std::max(1.0, paid)) : paid;
  }
  e.credit = std::min(90.0, e.credit + 0.08);
  e.missed = std::max(0.0, e.missed - 0.5);
}
} // namespace

double debt(const State &s) {
  double t = 0;
  for (const auto &l : s.eco.loans) t += l.left;
  return t + std::max(0.0, -s.eco.money.at("state"));
}
Json terms(const State &s) {
  const double n = population(s);
  struct Lack { const char *plan; double cover; };
  Lack lacks[] = {{"clinic", (count(s, "clinic") * 230.0) / n}, {"school", (count(s, "school") * 60.0) / std::max(1, pupils(s))}, {"flats", homes(s) / n}, {"park", count(s, "park") / 3.0}};
  std::stable_sort(std::begin(lacks), std::end(lacks), [](const Lack &a, const Lack &b) { return a.cover < b.cover; });
  std::vector<Json> builds, hard;
  for (const auto &x : lacks) {
    std::string best;
    for (const char *d : {"quarry", "harbour", "old"}) if (site(s, *findPlan(x.plan), d) && (best.empty() || (count(s, x.plan, best) && !count(s, x.plan, d)))) best = d;
    if (best.empty()) continue;
    Json j = Json::object();
    j["k"] = "build"; j["plan"] = x.plan; j["d"] = best; j["n"] = count(s, x.plan, best) + 1;
    builds.push_back(std::move(j));
  }
  const auto add = [&](const char *k, const char *limit, double v) { Json j = Json::object(); j["k"] = k; j[limit] = v; hard.push_back(std::move(j)); };
  if (s.facts.rule("pension") > 80) add("pension", "max", 80);
  if (s.facts.rule("tariff") > 30) add("tariff", "max", 30);
  if (s.facts.rule("dole") > 40) add("dole", "max", 40);
  if (s.facts.rule("tax") < 20) add("tax", "min", 20);
  if (s.facts.rule("primary") < 100) add("primary", "min", 100);
  if (s.facts.rule("upkeep") < 100 || hard.empty()) add("upkeep", "min", 100);
  const size_t turn = s.week / 24;
  Json out = Json::array();
  if (!builds.empty()) out.items.push_back(builds[0]);
  out.items.push_back(hard[turn % hard.size()]);
  if (hard.size() > 1) out.items.push_back(hard[(turn + 1) % hard.size()]);
  else if (builds.size() > 1) out.items.push_back(builds[1]);
  return out;
}
std::optional<std::string> mayBorrow(const State &s, const std::string &who, double size) {
  const Economy &e = s.eco;
  const Lender *l = lender(who);
  if (!l || std::none_of(l->sizes.begin(), l->sizes.end(), [&](const auto &z) { return z.first == size; })) return "Unknown loan.";
  if (e.frozen) return "Nobody lends to a town that did not pay. Ask again in " + std::to_string((e.frozen + YEAR - 1) / YEAR) + " years.";
  for (const auto &x : e.loans) if (x.who == who) return "You still owe money here. Pay that back first.";
  if (s.plan() && who != "bank") return "Not open to a planned economy.";
  if (who == "bonds" && approval(s) < 42) return "People do not trust you enough to lend you their savings.";
  if (who == "bank" && debt(s) + size > 15000 + e.credit * 800) return "The bank thinks you owe too much already. Ask for less.";
  if (who == "fund" && debt(s) > 60000) return "The fund does not lend to a town this deep in debt.";
  return {};
}
std::optional<std::string> borrow(State &s, const std::string &who, double size) {
  if (const auto no = mayBorrow(s, who, size)) return no;
  const Lender &from = *lender(who);
  double base = 0;
  for (const auto &z : from.sizes) if (z.first == size) base = z.second;
  Loan l;
  l.who = who;
  l.rate = std::max(1.0, jsRound((base + (60 - s.eco.credit) * 0.08) * 10) / 10);
  l.weeks = from.weeks;
  l.start = s.week + from.wait + 1;
  l.next = s.week + from.wait;
  l.raw = Json::object();
  l.raw["who"] = who;
  l.raw["weeks"] = l.weeks;
  l.raw["start"] = l.start;
  const auto part = [&](double a, const Json *c) {
    Part p{a, {}, Json::object()};
    p.raw["a"] = a;
    if (c) p.raw["c"] = *c, p.c = Condition::read(*c);
    l.open.push_back(std::move(p));
  };
  if (who == "fund") {
    const Json asks = terms(s);
    const size_t k = std::min(asks.items.size(), static_cast<size_t>(size == 24000 ? 1 : size == 36000 ? 2 : 3)); // the more money, the more conditions
    part(size / (k + 1), nullptr);
    for (size_t i = 0; i < k; i++) part(size / (k + 1), &asks.items[i]);
  } else part(size, nullptr);
  s.eco.loans.push_back(std::move(l));
  if (!from.wait) loans(s);
  return {};
}
std::optional<std::string> repay(State &s, const std::string &who) {
  auto &list = s.eco.loans;
  const auto l = std::find_if(list.begin(), list.end(), [&](const Loan &x) { return x.who == who; });
  if (l == list.end()) return "No such loan.";
  const double x = l->left, n = population(s);
  if (x > s.eco.money.at("state")) return "The town does not have that much.";
  if (who == "bonds") {
    double t = 0;
    for (const auto &g : s.groups) t += pay(s, "state", g.id, &g == &s.groups.back() ? x - t : std::floor((x * g.n) / n), "Loans paid back");
  } else pay(s, "state", "abroad", x, "Loans paid back");
  list.erase(l);
  s.eco.credit = std::min(90.0, s.eco.credit + 5);
  say(s, std::string("You paid back ") + lender(who)->name + " early.", "good");
  return {};
}
void loans(State &s) {
  Economy &e = s.eco;
  if (s.local && !s.local->seat) return; // they are only visible here, and paid in the seat
  if (e.frozen) e.frozen--;
  for (auto &l : e.loans) {
    receive(s, l);
    keepWord(s, l);
    fallDue(s, l);
  }
  for (const auto &l : e.loans)
    if (l.left <= 0 && l.open.empty() && s.week > l.start + 1) {
      e.credit = std::min(90.0, e.credit + 5);
      say(s, std::string("The loan from ") + lender(l.who)->name + " is paid back.", "good");
    }
  e.loans.erase(std::remove_if(e.loans.begin(), e.loans.end(), [&](const Loan &l) { return !(l.left > 0 || !l.open.empty() || s.week <= l.start + 1); }), e.loans.end());
}
} // namespace commcap
