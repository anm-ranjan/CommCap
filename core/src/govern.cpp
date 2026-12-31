#include "govern.hpp"
#include "deals.hpp"
#include "decisions.hpp"
#include "firms.hpp"
#include "loans.hpp"
#include "needs.hpp"
#include "planning.hpp"
#include "politics.hpp"
#include "questions.hpp"
#include "remedies.hpp"
#include "works.hpp"
#include <algorithm>
#include <cctype>

namespace commcap {
namespace {
using Entry = std::pair<const char *, Json>;
Json action(std::initializer_list<Entry> list) {
  Json j = Json::object();
  for (const auto &x : list) j[x.first] = x.second;
  return j;
}
void remember(State &s, const std::string &text) {
  Json x = Json::object();
  x["w"] = s.week;
  x["text"] = text;
  s.foe.done.items.insert(s.foe.done.items.begin(), std::move(x));
}
/** Gives an order. True when it worked, and then it goes on the list the player reads. */
bool order(State &s, const Json &a, const std::string &text = "") {
  if (act(s, a, true)) return false;
  if (!text.empty()) {
    remember(s, text);
    if (s.foe.done.items.size() > 8) s.foe.done.items.resize(8);
  }
  return true;
}
/** Moves a setting. False when it stopped at its limit, although it may have moved a little. */
bool move(State &s, const char *k, double by, const char *text = "") {
  const double v = s.facts.rule(k) + by;
  return order(s, action({{"t", "policy"}, {"k", k}, {"v", v}}), text) && s.facts.rule(k) == v;
}

// The remedies on the screen, as orders. dear: only while there is money to spare.
struct Step { const char *id, *policy; double by; const char *text; bool dear; };
constexpr Step STEPS[] = {
    {"tax", "tax", -2, "Lowered the income tax", true},
    {"pension", "pension", 15, "Raised the pensions", true},
    {"upkeep", "upkeep", 10, "Spent more on repairs", true},
    {"primary", "primary", 20, "Spent more on primary schools", true},
    {"wage", "wage", 2, "Raised wages", true},
    {"spread", "spread", 15, "Paid skilled work better", true},
    {"grain", "grain", 40, "Ordered more grain", true},
    {"lessgrain", "grain", -30, "Ordered less grain", false},
    {"fooddown", "foodPrice", -1, "Lowered the price of food", true},
    {"clothdown", "clothPrice", -1, "Lowered the price of cloth", true},
    {"clothup", "clothPrice", 1, "Raised the price of cloth", false},
    {"rentdown", "rentPrice", -1, "Lowered the rent", true},
    {"treats", "treats", 20, "Brought in goods from abroad", true},
    {"lesstreats", "treats", -20, "Brought in fewer goods", false},
    {"wares", "wares", 20, "Brought in household machines from abroad", true},
    {"tarFoodDown", "tarFood", -5, "Lowered the grain tariff", true},
    {"tarGoods", "tarGoods", -10, "Lowered the tariff on factory goods", true},
    {"home", "home", 25, "Sold more factory goods at home", false},
    {"patrolup", "patrol", 25, "Sent more patrols", true},
    {"patroldown", "patrol", -25, "Sent fewer patrols", false},
    {"oldplaces", "oldplaces", 10, "Paid for more places in the homes for the old", true},
    {"oldshare", "oldshare", -10, "Let residents of the homes for the old keep more of their pension", false},
    {"jobs", "jobs", 10, "Paid for public works", true},
    {"spiritsup", "spirits", 2, "Raised the price of spirits", false},
    {"spiritsdown", "spirits", -2, "Lowered the price of spirits", false},
    {"perks", "perks", -20, "Cut the privileges of officials", false},
    {"perksup", "perks", 20, "Gave officials more", false},
};
constexpr std::pair<const char *, const char *> CREWS[] = {{"farmhands", "farm"}, {"millhands", "mill"}, {"crews", "build"}, {"service", "service"}};

/** The average of one kind of payment over the last weeks, in this town */
double weekly(const State &s, const char *what) {
  const Json *stat = s.rest.find("stat"), *weeks = stat ? stat->find("weeks") : nullptr;
  if (!weeks || weeks->items.empty()) return 0;
  double t = 0;
  for (const auto &w : weeks->items) if (const Json *x = w.find(what)) t += x->number();
  return std::abs(t) / static_cast<double>(weeks->items.size());
}
/** What one point of the income tax or of the pensions is worth in a week, in the whole country */
double point(const State &s, const char *k) {
  const double v = s.facts.rule(k), people = population(s), all = people + (s.local ? s.local->voters.n : 0);
  return v > 0 ? weekly(s, std::string(k) == "tax" ? "Income tax" : "Pensions") / v * all / people : 0;
}
bool selling(const State &s, const char *g) { const auto x = s.eco.sell.find(g); return x != s.eco.sell.end() && x->second; }

void reply(State &s) {
  const std::string id = s.eco.ask.at("id").text(), &k = s.foe.k;
  int v = k == "spender" || k == "reform" ? 0 : 1;
  if (s.eco.money.at("state") < 9000) v = 1;
  if (v == harshAnswer(id)) v = 0;
  order(s, action({{"t", "answer"}, {"id", id}, {"v", std::min(v, answers(id) - 1)}}));
}
/** The firms the opponent invites, the favourite first. New kinds come last. */
std::vector<std::string> wishlist() {
  std::vector<std::string> out = {"appliances", "furniture", "cannery", "engines"};
  for (const auto &x : INDUSTRIES) if (std::find(out.begin(), out.end(), x.id) == out.end()) out.emplace_back(x.id);
  return out;
}
/** Buying what the town cannot make, and keeping machines alive */
void supplies(State &s) {
  Economy &e = s.eco;
  const double &cash = e.money.at("state");
  const bool plan = s.plan();
  const std::vector<const char *> offers = plan ? std::vector<const char *>{"bricks", "cloth", "furniture", "fish", "premium"} : std::vector<const char *>{"bricks", "premium", "access30", "cloth"};
  struct Want { const char *good; double least, size; };
  for (const Want &w : {Want{"timber", 60, 6}, Want{"machines", 6, 1}}) {
    if (e.goods.at(w.good) >= w.least || std::any_of(e.deals.begin(), e.deals.end(), [&](const Deal &d) { return d.good == w.good; })) continue;
    const auto sign = [&] {
      for (const auto &p : partners()) {
        const auto x = std::find_if(e.sells.begin(), e.sells.end(), [&](const auto &q) { return q.first == p.id; });
        if (x == e.sells.end() || std::find(x->second.begin(), x->second.end(), w.good) == x->second.end()) continue;
        if (std::any_of(e.deals.begin(), e.deals.end(), [&](const Deal &d) { return d.who == p.id; })) continue;
        for (const char *offer : offers)
          if (order(s, action({{"t", "deal"}, {"who", p.id}, {"good", w.good}, {"size", w.size}, {"offer", offer}}), std::string("Signed a deal for ") + w.good)) return;
      }
    };
    sign();
  }
  if (cash > 8000)
    for (const auto &p : s.projects) {
      if (!p.wait || *p.wait == "money") continue;
      // What this site still needs and neither the yard nor a ship at sea can cover, before the first order
      std::vector<std::pair<const char *, double>> missing;
      for (const char *g : {"timber", "bricks", "machines"}) {
        const double all = findPlan(p.plan)->needs(g);
        double n = all - std::floor((all * p.paid) / 4) - e.goods.at(g);
        for (const auto &o : e.orders) if (o.g == g) n -= o.n;
        if (n > 0) missing.emplace_back(g, n);
      }
      for (const auto &m : missing) order(s, action({{"t", "buy"}, {"g", m.first}, {"n", m.second}}));
    }
  if (plan) {
    std::vector<std::string> worn;
    for (const auto &w : s.facts.wear) worn.push_back(w.first);
    for (const auto &k : worn) {
      if (!(s.facts.wear[k] < 60) || !exists(s, k)) continue;
      const bool coming = std::any_of(e.orders.begin(), e.orders.end(), [](const Order &o) { return o.g == "machines" && o.n; });
      if (e.goods.at("machines") < 2 && !coming) order(s, action({{"t", "buy"}, {"g", "machines"}, {"n", 2}}));
      order(s, action({{"t", "repair"}, {"k", k}}), "Replaced worn machines");
    }
    if (s.facts.rule("home") < 50 && idleCash(s) > 0.1 && *e.fx > 8000) move(s, "home", 25);
    if (s.firms.empty() && idleCash(s) > 0.15 && cash > 16000) order(s, action({{"t", "found"}, {"k", "furniture"}}), "Founded a furniture factory");
    return;
  }
  if (s.projects.size() < 2 && s.mill.level < std::min(6, s.week / 120) && cash > 16000) order(s, action({{"t", "build"}, {"plan", "looms"}, {"bid", "solid"}}), "Ordered: new looms for the mill");
  if (jobless(s) > population(s) * 0.04)
    for (const std::string &k : wishlist())
      if (courts(s, k, "free").ok && order(s, action({{"t", "invite"}, {"k", k}, {"pull", "free"}}), "Invited a firm")) break;
}
/** When money runs out, each side takes back what hurts least */
void save(State &s, double cash, double flow) {
  const std::string &k = s.foe.k;
  const auto rule = [&](const char *x) { return s.facts.rule(x); };
  if (!s.plan()) {
    if (k == "spender" && cash < 0 && debt(s) < 12000) {
      if (!order(s, action({{"t", "borrow"}, {"who", "bank"}, {"size", 15000}}), "Borrowed from the bank")) move(s, "tax", 2, "Raised the income tax");
    } else if (rule("jobs") > 0) move(s, "jobs", -10, "Cut the public works");
    else if (rule("patrol") > 0) move(s, "patrol", -25, "Sent fewer patrols");
    else if (rule("upkeep") > 60) move(s, "upkeep", -10, "Cut spending on repairs");
    else move(s, "tax", 1, "Raised the income tax");
    return;
  }
  // Goods bought abroad bring crowns back when they are sold. Prices rise further when people have more than they can spend.
  const bool full = idleCash(s) > 0.12;
  if (*s.eco.fx > 20000 && rule("treats") < 100) move(s, "treats", 20, "Brought in goods from abroad");
  else if (rule("spread") > 25 && flow < -400) move(s, "spread", -5, "Cut the extra pay for skilled work");
  else if (rule("foodPrice") < (full ? 10 : 8)) move(s, "foodPrice", 1, "Raised the price of food");
  else if (rule("clothPrice") < (full ? 14 : 11)) move(s, "clothPrice", 1, "Raised the price of cloth");
  else if (rule("rentPrice") < 6) move(s, "rentPrice", 1, "Raised the rent");
  else if (rule("perks") > (k == "hard" ? 60 : 0)) move(s, "perks", -20, "Cut the privileges of officials");
  if (cash < -3000 && flow < 0) order(s, action({{"t", "print"}, {"n", 10000}}), "Printed money");
}
/** Takes gifts back while there is still money, as much as is missing. Capitalist side. */
bool takeBack(State &s, double cash, double flow) {
  if (flow >= 0 || cash + flow * YEAR > 12000) return false;
  const bool cutter = s.foe.k == "cutter";
  double gap = -flow;
  bool did = false;
  const double a = point(s, "pension"), b = point(s, "tax"), pension = s.facts.rule("pension"), tax = s.facts.rule("tax");
  if (const double by = std::min({15.0, pension - (cutter ? 80 : 100), a > 0 ? std::ceil(gap / a) : 0}); by >= 1) {
    if (move(s, "pension", -by, "Lowered the pensions")) gap -= by * a, did = true;
  }
  if (const double by = std::min({4.0, (cutter ? 22 : 26) - tax, b > 0 && gap > 0 ? std::ceil(gap / b) : 0}); by >= 1) did = move(s, "tax", by, "Raised the income tax") || did;
  // Schooling above what is usual goes next
  if (!cutter && gap > 0)
    for (const auto &[k, least] : {std::pair{"university", 0.0}, std::pair{"trades", 60.0}})
      if (const double v = s.facts.rule(k); v > least) return move(s, k, -std::min(20.0, v - least), "Cut the budget of the higher schools") || did;
  return did;
}
/** Foreign money, repairs, reforms and the border. Only on the communist side. */
void planPolicy(State &s) {
  const std::string &k = s.foe.k;
  const double &fx = *s.eco.fx;
  const auto rule = [&](const char *x) { return s.facts.rule(x); };
  const auto exporting = [&](bool v, const char *text) { order(s, action({{"t", "export"}, {"g", "cloth"}, {"v", v}}), text); };
  if (fx < 5000) {
    if (!selling(s, "cloth")) exporting(true, "Sent cloth abroad for foreign money");
    else if (rule("treats") != 0) move(s, "treats", -20, "Brought in fewer goods");
    else if (rule("grain") > 80) move(s, "grain", -30, "Ordered less grain");
  } else if (fx > 11000) {
    if (selling(s, "cloth") && s.facts.queueCloth > 0.1) exporting(false, "Kept the cloth for the shops");
    if (rule("treats") < 60 && idleCash(s) > 0.15) move(s, "treats", 20, "Brought in goods from abroad");
    if (s.facts.queueFood > 0.05 && rule("grain") < 260) move(s, "grain", 40, "Ordered more grain");
  }
  if (rule("upkeep") < 90 && s.facts.roads < 80) move(s, "upkeep", 10, "Spent more on repairs");
  if (k == "reform") for (const char *r : {"plots", "shops", "councils", "press"}) if (order(s, action({{"t", "reform"}, {"k", r}}), "Carried out a reform")) break;
  if (k == "hard" && !s.facts.closed && s.facts.rivalLife > approval(s) + 6 && s.week - s.foe.since > 60) order(s, action({{"t", "border"}}), "Closed the border");
}
/** Moves six people from the firm with the most hands */
bool sendCrew(State &s, const std::string &to) {
  const auto h = hands(s);
  const std::pair<std::string, double> *from = nullptr;
  for (const auto &x : h) if (x.first != to && exists(s, x.first) && x.second > 24 && (!from || x.second > from->second)) from = &x;
  return from && order(s, action({{"t", "move"}, {"from", from->first}, {"to", to}, {"n", 6}}), "Moved people to other work");
}
/** Carries out one remedy. False when this opponent will not, or cannot. */
bool carryOut(State &s, const Remedy &x, double cash, bool rich, double flow) {
  const std::string &k = s.foe.k, tab = x.go[0], key = x.go.size() > 1 ? x.go[1] : "";
  if (x.no || x.busy) return false;
  if (const Plan *plan = tab == "build" ? findPlan(key) : nullptr) {
    if (s.projects.size() > 2 || cash < (k == "cutter" ? 12000 : 6000) || std::any_of(s.projects.begin(), s.projects.end(), [&](const Project &p) { return p.plan == key; })) return false;
    Json a = action({{"t", "build"}, {"plan", key}, {"bid", s.plan() ? "state" : k == "cutter" ? "cheap" : "solid"}});
    if (x.go.size() > 2) a["d"] = x.go[2];
    std::string name = plan->name;
    for (auto &c : name) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
    return order(s, a, "Ordered: " + name);
  }
  if (!s.plan() && (x.id == "law" || (x.id == "sue" && cash > 9000))) return order(s, action({{"t", x.id}}), x.id == "law" ? "Passed a competition law" : "Took Belmonte Stores to court");
  if (x.id == "fooddeal" && !s.plan())
    for (const auto &p : partners()) {
      const auto y = std::find_if(s.eco.sells.begin(), s.eco.sells.end(), [&](const auto &q) { return q.first == p.id; });
      if (y == s.eco.sells.end() || std::find(y->second.begin(), y->second.end(), "food") == y->second.end()) continue;
      for (const char *offer : {"bricks", "premium", "access30", "cloth"})
        if (order(s, action({{"t", "deal"}, {"who", p.id}, {"good", "food"}, {"size", 240}, {"offer", offer}}), "Signed a deal for grain")) return true;
    }
  for (const auto &c : CREWS) if (x.id == c.first) return sendCrew(s, c.second);
  if (x.id == "target") {
    if (k == "hard") return false;
    std::vector<std::string> firms;
    for (const auto &t : s.facts.target) firms.push_back(t.first);
    for (const auto &f : firms) order(s, action({{"t", "target"}, {"k", f}, {"v", 100}}));
    return true;
  }
  if (tab == "act") return !(key == "border" && k == "hard") && order(s, action({{"t", key}}), x.id == "doctors" ? "Called doctors from abroad" : "Settled a dispute");
  const auto step = std::find_if(std::begin(STEPS), std::end(STEPS), [&](const Step &q) { return x.id == q.id; });
  if (step == std::end(STEPS) || (step->dear && !rich)) return false;
  // A gift has to fit into what every week leaves over. The books cover eight weeks, so the next one waits until the last one shows in them.
  if (!s.plan() && (x.id == "tax" || x.id == "pension") && (s.week % 12 != 2 || flow < -step->by * (x.id == "tax" ? 1 : -1) * point(s, step->policy) + 100)) return false;
  if (x.id == "clothup" && s.facts.rule("clothPrice") >= 12) return false;
  const bool perks = std::string(step->policy) == "perks";
  if (perks && ((k == "hard" && step->by < 0) || (k == "reform" && step->by > 0))) return false;
  return move(s, step->policy, step->by, step->text);
}
/** The promises first, then the largest groups with the greatest need. Two orders a month. */
void help(State &s, double cash, bool rich, double flow) {
  struct Subject { std::string id, k; double x; };
  std::vector<Subject> list;
  const auto all = allNeeds(s);
  for (size_t i = 0; i < all.size(); i++) {
    const Group &g = s.groups[i];
    const Feelings &now = all[i];
    const auto order = worst(now);
    if (order.empty()) continue;
    for (size_t j = 0; j < std::min<size_t>(order.size(), s.plan() ? 1 : 3); j++) {
      const std::string k = NEED_NAMES[order[j]];
      const bool said = std::any_of(s.foe.said.begin(), s.foe.said.end(), [&](const auto &x) { return x.id == g.id && x.k == k; });
      list.push_back({g.id, k, now.list[order[j]].pain * g.n * (said ? 2 : 1)});
    }
  }
  std::stable_sort(list.begin(), list.end(), [](const Subject &a, const Subject &b) { return a.x != b.x ? a.x > b.x : a.id + a.k < b.id + b.k; });
  const size_t most = s.plan() ? 5 : 12;
  if (list.size() > most) list.resize(most);
  int acts = 0;
  for (const auto &x : list) {
    if (acts >= 2) break;
    for (const auto &r : remedies(s, s.group(x.id), x.k))
      if (carryOut(s, r, cash, rich, flow)) { acts++; break; }
  }
}
} // namespace

/** What an ordinary week brings or costs: loans and building sites come and go, so they are left out */
double balance(const State &s) {
  const Json *stat = s.rest.find("stat"), *weeks = stat ? stat->find("weeks") : nullptr;
  if (!weeks || weeks->items.empty()) return 0;
  double t = 0;
  for (const auto &w : weeks->items)
    for (const auto &x : w.members)
      if (x.first != "Loans" && x.first != "Public works" && x.first != "Printed money" && x.first != "Bonuses" && x.first != "The road between the towns") t += x.second.number();
  return t / static_cast<double>(weeks->items.size());
}
double committed(const State &s) {
  double t = 0;
  for (const auto &p : s.projects) for (size_t i = p.paid; i < p.parts.size(); i++) t += p.parts[i];
  return t;
}

void firstOrders(State &s) {
  const std::string &k = s.foe.k;
  const auto now = [&](const char *x) { return s.facts.rule(x); };
  const auto set = [&](const char *x, double v, const char *text) { if (now(x) != v) order(s, action({{"t", "policy"}, {"k", x}, {"v", v}}), text); };
  if (k == "cutter") {
    set("tax", std::max(12.0, now("tax") - 6), "Cut the income tax");
    set("upkeep", 80, "Cut spending on repairs");
    set("primary", 50, "Cut the budget of the primary schools");
    set("trades", 40, "Cut the vocational school");
    set("university", 0, "Stopped paying for university places");
  } else if (k == "spender") {
    set("pension", std::min(150.0, now("pension") + 20), "Raised the pensions");
    set("primary", 110, "Spent more on primary schools");
    set("trades", 100, "Spent more on the vocational school");
    set("university", 40, "Paid for university places");
  } else if (k == "hard") {
    set("trades", 120, "Spent more on the vocational school");
    set("university", 0, "Stopped paying for university places");
    set("perks", std::min(100.0, now("perks") + 30), "Gave officials more");
    if (s.houses) set("allot", 2, "Gave the best homes to officials");
    for (const char *f : {"farm", "mill", "kiln"}) order(s, action({{"t", "target"}, {"k", f}, {"v", 115}}));
    remember(s, "Raised the targets");
  } else if (k == "reform") {
    set("university", 40, "Paid for university places");
    set("perks", 0, "Closed the special shops");
    if (s.houses) set("allot", 1, "Gave homes to whoever has waited longest");
    set("spread", std::max(25.0, now("spread")), "Paid skilled work better");
  }
}
void govern(State &s) {
  if (!s.foe.power) return;
  if (!s.eco.ask.isNull()) reply(s);
  if (s.week % 4 != 2) return;
  const bool two = !s.plan() && s.local; // one treasury pays for both towns
  const double cash = s.eco.money.at("state") - committed(s) - (two ? s.local->voters.owed : 0), flow = balance(s) + (two ? s.local->voters.flow : 0);
  const bool rich = cash > 9000 && (s.plan() ? flow > 60 || cash + flow * 100 > 25000 : flow > 250);
  supplies(s);
  const bool took = !s.plan() && s.week % 12 == 2 && takeBack(s, cash, flow);
  if (!took && cash < 6000 && flow < 150) save(s, cash, flow);
  if (s.plan()) planPolicy(s);
  help(s, cash, rich, flow);
}
} // namespace commcap
