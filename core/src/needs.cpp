#include "needs.hpp"
#include "learning.hpp"
#include "people.hpp"
#include "wants.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr double PER_HOME = 5, PER_FLATS = 30, CAMP_HOMES = 40, PARK = 170, CLINIC = 230, SCHOOL_SIZE = 60, HALL = 260;

double at(const State &s, const std::string &d) {
  double n = 0;
  for (const auto &g : s.groups) if (d == profile(g.id).home) n += g.n;
  return n;
}
double camps(const State &s, const std::string &d) {
  const auto i = s.facts.camp.find(d);
  return i != s.facts.camp.end() && i->second > 0 ? CAMP_HOMES : 0;
}
double homes(const State &s, const std::string &d) { return count(s, "cottage", d) * PER_HOME + count(s, "flats", d) * PER_FLATS + camps(s, d); }
double newcomers(const State &s) { return s.folk.arrived - s.facts.arrivedBefore; }
/** How thin the ice under the bank is, 0 to 1 */
double strain(const Bank &b) { return clamp((b.credit / 75000) * (b.land - 0.6) * (1.35 - b.held / 60) * (1 + 0.25 * b.saved), 0, 1); }
/** How hard the brake bites when the bank must reach a stricter rule */
double squeeze(const State &s) {
  const Bank &b = s.facts.bank;
  return b.bust != 0 ? 0 : clamp((s.facts.rule("reserve") - b.held) / 25, 0, 1.4) * clamp((strain(b) - 0.1) * 3, 0, 1);
}
/** Savings there is nothing to buy with, 0 to 1 */
double idleCash(const State &s) {
  double t = 0;
  for (const auto &g : s.groups) t += s.facts.money.at(g.id);
  return clamp((t / population(s) - 450) / 1100, 0, 1);
}
/** How many had to leave the trade they knew. Newcomers never had one here. */
double sentAway(const State &s, const std::string &work) {
  double more = 0, shift = 0;
  for (const auto &g : s.groups) if (profile(g.id).is(work.c_str())) more += g.n - profile(g.id).start;
  for (const auto &x : s.facts.shift) if (x.first == work) shift = x.second;
  return std::max(0.0, -shift - std::max(0.0, more));
}

/** Collects the losses of one group. Small ones are not worth a word, and their facts are never built. */
struct Losses {
  Feelings &out;
  template <class F> void operator()(Need k, const char *why, double loss, F facts) {
    if (loss > 0.5) out.list[k].parts.push_back({why, loss, facts()});
  }
  void operator()(Need k, const char *why, double loss) {
    (*this)(k, why, loss, [] { return Json::object(); });
  }
};
Json facts(std::initializer_list<std::pair<const char *, Json>> list) {
  Json j = Json::object();
  for (const auto &x : list) j.members.emplace_back(x.first, x.second);
  return j;
}

/** Banks, big firms and dear land. Only the capitalist side knows these. */
void capitalNeeds(const State &s, const Profile &p, Losses &L) {
  const Facts &f = s.facts;
  if (p.owner()) {
    if (f.suit) L(Work, "suit", 18);
    return;
  }
  const bool credit = p.is("build") || p.is("shop"); // trades that live on credit
  L(Cost, "bigshop", std::max(0.0, f.mono - 0.3) * 45, [&] { return facts({{"up", jsRound((markup(s) - 1) * 100)}}); });
  if (f.bank.bust != 0) L(Work, "bust", (12 + (credit ? 12 : 0)) * (f.bank.hit != 0 ? f.bank.hit : 1));
  L(Work, "squeeze", squeeze(s) * (credit ? 22 : 12));
  if (f.bank.bust == 0 && credit) L(Work, "tight", std::max(0.0, f.bank.held - 30) * 0.4, [&] { return facts({{"held", jsRound(f.bank.held)}}); });
  L(Home, "land", std::max(0.0, f.bank.land - 1.2) * 42, [&] { return facts({{"up", jsRound((f.bank.land - 1) * 100)}}); });
}

/** Queues, targets, flat pay and worn machines. Only the communist side knows these. */
void planNeeds(State &s, const Group &g, const Profile &p, Losses &L, double net) {
  const Facts &f = s.facts;
  const bool owner = p.owner(), pension = p.is("pension");
  L(Health, "cold", f.cold * 75);
  if (!owner && !pension) L(Cost, "nothing", idleCash(s) * 38 * (1 - f.rule("treats") / 160), [&] { return facts({{"save", jsRound(f.money.at(g.id) / g.n)}}); });
  if (const auto w = f.wear.find(p.work); w != f.wear.end()) L(Work, "worn", std::max(0.0, 65 - w->second) * 0.7, [&] { return facts({{"k", p.work}}); });
  if (pension) L(Work, "pension", clamp(18 + (100 - f.rule("pension")) * 0.5, 0, 60));
  else {
    const auto i = f.target.find(p.work);
    const double target = i != f.target.end() && i->second != 0 ? i->second : 100, wage = f.rule("wage");
    L(Work, "pace", f.tired * 55 + std::max(0.0, target - 105) * 0.5, [&] { return facts({{"t", target}}); });
    L(Work, "flatpay", p.skilled ? std::max(0.0, 22 - f.rule("spread")) * 1.1 : 0);
    L(Work, "lowwage", std::max(0.0, 34 - wage) * 2.2, [&] { return facts({{"wage", wage}}); });
    if (!owner) {
      const double away = sentAway(s, p.work);
      L(Work, "moved", std::min(24.0, away * 0.5), [&] { return facts({{"n", away}}); });
    }
  }
  if (f.broke) L(Work, "broke", 10 + (1 - f.part) * 60);
  if (!owner) {
    double service = 0;
    for (const auto &h : hands(s)) if (h.first == "service") service = h.second;
    L(Rest, "noservice", std::max(0.0, 1 - service / (population(s) * 0.055)) * 16);
  }
  const double own = owner ? 0.25 : 1, food = f.rule("foodPrice"), cloth = f.rule("clothPrice"), rent = f.rule("rentPrice"), perks = f.rule("perks"); // officials have special shops
  L(Cost, "queuefood", f.queueFood * 120 * own, [&] { return facts({{"q", jsRound(f.queueFood * 100)}}); });
  L(Cost, "queuecloth", f.queueCloth * 75 * own, [&] { return facts({{"q", jsRound(f.queueCloth * 100)}}); });
  L(Cost, "food", std::max(0.0, food * eats(g) / g.n / net - 0.2) * 210, [&] { return facts({{"price", food}, {"set", 1}}); });
  if (!owner) L(Cost, "rentup", std::max(0.0, rent - 5) * 7, [&] { return facts({{"rent", rent}}); });
  L(Cost, "cloth", std::max(0.0, cloth / net - 0.24) * 170, [&] { return facts({{"price", cloth}, {"set", 1}}); });
  if (!owner) L(Faith, "perks", perks * (f.press ? 0.42 : 0.24));
  else L(Rest, "noperks", std::max(0.0, 40 - perks) * 0.8);
  L(Faith, "closed", f.closed ? 30 : 0);
}

/** The share of their wishes that people cannot fulfil, and what stands in the way of each */
void wantNeeds(const State &s, const Group &g, Losses &L) {
  const auto list = supply(s, g, wanting(s));
  double tot = 0;
  for (int k = 0; k < WANTS; k++) tot += LADDER[k].weight * list[k].want;
  if (tot <= 0) return;
  for (int k = 0; k < WANTS; k++) {
    const Supply &q = list[k];
    const WantRow &row = LADDER[k];
    const double lack = 1 - q.has;
    if (lack <= 0) continue;
    const char *why = q.works <= q.pays && q.works <= q.got ? row.noWorks : q.got < q.pays ? row.noGoods : row.dear;
    L(More, why, (100 * row.weight * q.want * lack) / tot, [&] {
      return facts({{"k", row.name}, {"plan", s.plan()}, {"want", jsRound(q.want * 100)}, {"has", jsRound(q.has * 100)}, {"power", s.facts.power}, {"tar", s.facts.rule("tarGoods")}});
    });
  }
}
void learnNeeds(const State &s, Losses &L) {
  L(Learning, "crowdedclass", std::max(0.0, 1 - care(s)) * 9, [&] { return facts({{"p", s.policy.primary}}); });
  L(Learning, "untaught", std::max(0.0, 0.6 - s.learn.known) * 65 * clamp(1.25 * (1 - lessons(s)), 0, 1), [&] { return facts({{"v", jsRound(s.learn.known * 100)}}); });
  L(Learning, "nodegree", clamp((s.week - 240) * 0.016, 0, 14) * (1 - clamp(s.policy.university / 60, 0, 1)));
}
} // namespace

double income(const State &s, const Group &g) {
  const Profile &p = profile(g.id);
  if (s.plan()) return s.facts.pay.at(g.id);
  return p.is("pension") ? 29 * (0.4 + (0.6 * s.facts.rule("pension")) / 100) : p.owner() ? 90 : s.facts.wage.at(p.work);
}

std::vector<std::pair<std::string, double>> hands(State &s) {
  auto &shift = s.facts.shift;
  auto h = shift;
  for (size_t i = 0; i < h.size(); i++) {
    h[i].second = 0;
    for (const auto &g : s.groups) if (h[i].first == profile(g.id).work) h[i].second += g.n;
    h[i].second += shift[i].second;
  }
  for (size_t i = 0; i < h.size(); i++) {
    if (h[i].second >= 0) continue;
    const double less = h[i].second;
    size_t big = 0;
    for (size_t j = 1; j < h.size(); j++) if (h[j].second > h[big].second) big = j;
    shift[big].second += less;
    shift[i].second -= less;
    h[big].second += less;
    h[i].second = 0;
  }
  return h;
}

double gini(const State &s) {
  std::vector<std::pair<double, double>> own;
  for (const auto &g : s.groups)
    own.emplace_back(g.n, 48 * income(s, g) * (1 - (static_cast<double>(g.out) / g.n) * (1 - s.facts.rule("dole") / 100)) + (2 * s.facts.money.at(g.id)) / g.n);
  std::stable_sort(own.begin(), own.end(), [](const auto &a, const auto &b) { return a.second < b.second; });
  double n = 0, all = 0, below = 0, area = 0;
  for (const auto &o : own) n += o.first, all += o.first * o.second;
  for (const auto &[k, v] : own) {
    area += k * (2 * below + k * v);
    below += k * v;
  }
  return clamp(1 - area / (n * all), 0, 1);
}

Feelings needs(State &s, const Group &g) {
  Feelings out;
  Losses L{out};
  const Facts &f = s.facts;
  const Profile &p = profile(g.id);
  const std::string d = p.home;
  const bool east = d == "quarry", cut = !f.linked(), plan = s.plan(), owner = p.owner(), pension = p.is("pension");
  const double all = population(s), here = at(s, d), fresh = newcomers(s);
  // Grown children who wait for a home of their own count as well, two to a household
  const double living = here + jsRound(((s.young / 2.0) * here) / all), cap = homes(s, d), lacking = std::max(0.0, living - cap),
               net = income(s, g) * (1 - (plan ? 0 : f.rule("tax") / 100)), idle = static_cast<double>(g.out) / g.n;
  if (!owner) {
    L(Home, plan ? "list" : "crowded", std::min(75.0, (lacking / living) * 230), [&] { return facts({{"short", lacking}, {"d", d}, {"cap", cap}, {"living", living}, {"fresh", fresh}}); });
    L(Home, "tents", (clamp(living - cap + camps(s, d), 0, camps(s, d)) / living) * 90, [&] { return facts({{"d", d}, {"left", f.camp.at(d)}}); });
    L(Home, "rent", std::max(0.0, f.rent.at(d) / net - 0.22) * 170, [&] { return facts({{"rent", f.rent.at(d)}, {"d", d}}); });
  }
  if (plan) planNeeds(s, g, p, L, net);
  else {
    if (pension) L(Work, "pension", clamp(18 + (100 - f.rule("pension")) * 0.5, 0, 60));
    else if (owner) L(Work, "profit", f.money.at("mill") < 9000 ? 45 : s.millJobs < f.millCap * 0.6 ? 25 : 0);
    else {
      L(Work, "idle", idle * 105 + (idle > 0.02 ? 8 : 0), [&] { return facts({{"out", g.out}, {"n", g.n}, {"at", p.work}, {"cut", cut}, {"share", f.millShare}, {"modern", f.millModern}}); });
      if (p.is("farm")) L(Work, "cheapfood", (1 - f.priceOwnFood) * 90);
    }
    if (f.broke) L(Work, "broke", (pension || p.is("state") ? 90 : 44) * (1 - f.part));
    if (f.strike && p.is(f.strike->at.c_str())) L(Work, "strike", 40, [&] { return facts({{"left", f.strike->left}}); });
    L(Work, "tax", std::max(0.0, f.rule("tax") - 16) * 1.4, [&] { return facts({{"tax", f.rule("tax")}}); });
    const double meal = ((f.priceFood * eats(g)) / g.n) * (1 - f.rule("bread") / 100), pays = net * (1 - idle) + ((income(s, g) * f.rule("dole")) / 100) * idle;
    L(Cost, "cloth", std::max(0.0, (f.priceCloth * 0.9) / pays - 0.14) * 210, [&] { return facts({{"price", f.priceCloth}, {"tariff", f.rule("tariff")}, {"jobs", s.millJobs}, {"modern", f.millModern}}); });
    L(Cost, "food", std::max(0.0, meal / pays - 0.14) * 210, [&] { return facts({{"price", meal}}); });
    capitalNeeds(s, p, L);
    if (!owner) {
      const double gap = gini(s);
      L(Cost, "dear", std::max(0.0, f.rule("tarGoods") - 20) * 0.32, [&] { return facts({{"t", f.rule("tarGoods")}}); });
      L(Faith, "unfair", std::max(0.0, gap - 0.3) * 110, [&] { return facts({{"gap", jsRound(gap * 100)}}); });
    } else if (f.rule("wealth") != 0) L(Work, "wealthtax", f.rule("wealth") * 0.9, [&] { return facts({{"rate", f.rule("wealth")}}); });
  }
  // A clinic serves households, a school serves children of school age. Without a bridge each bank has only its own.
  const int kids = kidsOf(g);
  for (const bool clinic : {true, false}) {
    const char *kind = clinic ? "clinic" : "school";
    const Need k = clinic ? Health : Learning;
    const double tent = clinic && f.ward != 0 ? 1 : 0, there = count(s, kind, "quarry") + tent, west = count(s, kind) - there + 2 * tent, serves = clinic ? CLINIC : SCHOOL_SIZE;
    const auto need = [&](int bank) { // -1: both, 0: west, 1: east
      double n = 0;
      for (const auto &h : s.groups) if (bank < 0 || (std::string(profile(h.id).home) == "quarry") == (bank == 1)) n += clinic ? h.n : kidsOf(h, 6, 14);
      return clinic ? n : std::max(1.0, n);
    };
    const double mine = cut ? ((east ? there : west) * serves) / need(east) : ((count(s, kind) + tent) * serves) / need(-1);
    if (cut && east && there == 0) L(k, clinic ? "noclinicfar" : "noschoolfar", f.ferry2 ? 32 : 62, [&] { return facts({{"d", d}}); });
    else if (clinic || kids) L(k, clinic ? "noclinic" : "noschool", std::max(0.0, 1 - mine) * 90, [&] { return facts({{"d", d}, {"serve", jsRound(std::min(1.0, mine) * 100)}, {"fresh", fresh}}); });
    if (!clinic && kids) learnNeeds(s, L);
  }
  if (f.fever != 0) L(Health, "fever", std::min(45.0, f.fever * 3));
  if (cut) L(Reach, f.open ? "bridgeshut" : "ferry", (east ? 62 : 14) * (f.ferry2 ? 0.42 : 1), [&] { return facts({{"two", f.ferry2}}); });
  else if (!f.tram) L(Reach, "far", (east ? 18 : 9) * (1 - 0.6 * f.drive));
  L(Reach, "roads", std::max(0.0, 85 - f.roads) * 1.1, [&] { return facts({{"roads", jsRound(f.roads)}}); });
  if (f.roadShut != 0) L(Reach, "roadshut", 25);
  L(Faith, "nohall", std::max(0.0, 1 - (count(s, "hall") * HALL) / all) * 95);
  const double green = count(s, "park", d);
  L(Rest, green != 0 ? "fullpark" : "nopark", std::max(0.0, 1 - (green * PARK) / living) * 36, [&] { return facts({{"d", d}, {"living", living}, {"room", green * PARK}, {"fresh", fresh}}); });
  wantNeeds(s, g, L);
  if (east && !f.clean) L(Rest, "smoke", 14);
  if (d == "harbour" && !f.clean && std::any_of(s.firms.begin(), s.firms.end(), [](const Firm &x) { return x.k == "cannery" && x.hands; })) L(Rest, "smell", 16);

  double pains = 0, cares = 0, most = -1e300;
  for (int k = 0; k < NEEDS; k++) {
    NeedState &r = out.list[k];
    std::stable_sort(r.parts.begin(), r.parts.end(), [](const Reason &a, const Reason &b) { return a.loss > b.loss; });
    double lost = 0;
    for (const auto &x : r.parts) lost += x.loss;
    r.value = clamp(100 - lost, 0, 100);
    r.care = k == More ? weight(s, g) : p.care[k];
    r.pain = (100 - r.value) * r.care;
    pains += r.pain;
    cares += r.care;
    most = std::max(most, r.pain);
  }
  out.mood = clamp(100 - (0.62 * pains) / cares - (0.36 * most) / 1.4, 0, 100);
  return out;
}
void measure(State &s) { for (auto &g : s.groups) g.mood = needs(s, g).mood; }

Json Feelings::write() const {
  Json j = Json::object(), rows = Json::array();
  for (int k = 0; k < NEEDS; k++) {
    Json r = Json::object(), parts = Json::array();
    for (const auto &x : list[k].parts) parts.items.push_back(facts({{"why", x.why}, {"loss", x.loss}, {"v", x.facts}}));
    r["k"] = NEED_NAMES[k]; r["v"] = list[k].value; r["c"] = list[k].care; r["parts"] = std::move(parts); r["pain"] = list[k].pain;
    rows.items.push_back(std::move(r));
  }
  j["list"] = std::move(rows);
  j["mood"] = mood;
  return j;
}
} // namespace commcap
