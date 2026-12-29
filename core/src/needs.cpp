#include "needs.hpp"
#include "kin.hpp"
#include "retire.hpp"
#include "site.hpp"
#include "allot.hpp"
#include "electric.hpp"
#include "works.hpp"
#include "bank.hpp"
#include "learning.hpp"
#include "people.hpp"
#include "firms.hpp"
#include "hardship.hpp"
#include "places.hpp"
#include "street.hpp"
#include "spirits.hpp"
#include "wants.hpp"
#include <algorithm>

namespace commcap {
struct Town {
  double all = 0, fresh = 0, gap = 0, service = 0, favours = 0;
  struct Place { double here = 0, homes = 0, tents = 0, parks = 0; };
  std::map<std::string, Place> at;      // each district
  double clinicsEast = 0, clinicsAll = 0, schoolsEast = 0, schoolsAll = 0, halls = 0, smallClasses = 0, taught = 0;
  double sick[2] = {0, 0}, pupils[2] = {0, 0}; // whom clinics and schools serve, west and east of the river
  Wishes want{};
  Offer offer{};
  bool lowCoal = false;                 // homes lack power because coal is short
  std::map<std::string, double, std::less<>> away; // by trade: how many had to leave it
  double idleCash = 0, carts = 0, strain = 0;
  std::string sootAt;                   // where the smoke of the power station comes down
  double soot = 0;
  std::map<std::string, double> elsewhere; // by trade: households who learned it and work in another firm
  std::map<int, Street> streets;        // by shop: who lives around it
  std::vector<int> clinics, schools, parks;
  struct Ways { std::optional<double> clinic, school, park; };
  std::map<int, Ways> ways;             // from each lot with a home, in minutes
};
namespace {
constexpr double CAMP_HOMES = 40, PARK = 170, CLINIC = 230, SCHOOL_SIZE = 60, HALL = 260;

double camps(const State &s, const std::string &d) {
  const auto i = s.facts.camp.find(d);
  return i != s.facts.camp.end() && i->second > 0 ? CAMP_HOMES : 0;
}
/** Minutes a way may take before anybody minds, and what each further minute costs. People go to work and to school every day, to the others now and then. */
constexpr double GAP = 0.15; // from here on fortunes seem unfair to single households. In whole campaigns the gap lies between 0.12 and 0.23.
constexpr double OWN_SHARE = 0.3; // how much each percent of the pension that goes to the home for the old hurts
constexpr double NO_KIDS = 0.4; // schools matter less to those without children, but they do matter
constexpr double EASY = 3, TO_WORK = 3, TO_SCHOOL = 2, TO_CLINIC = 2, TO_PARK = 1.5;
constexpr double TIRED = 40, HALFWAY = 5; // points of rest that the way to work can cost at the most, and the minutes above EASY at which half of it is reached. The first minutes count most, and a ferry does not take everything.
double newcomers(const State &s) { return s.folk.arrived - (s.flow.h.empty() ? 0 : s.flow.h.front()); }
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
  bool words = true; // false: only the sums, because nobody reads the reasons
  std::array<double, NEEDS> sum{};
  template <class F> void operator()(Need k, const char *why, double loss, F facts) {
    if (!(loss > 0.5)) return;
    loss = std::min(loss, 1000.0); // without any income a price is infinitely dear, and JSON knows no such number
    if (words) out.list[k].parts.push_back({why, loss, facts()});
    else sum[k] += loss;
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

/** Counts everything once that is the same for everybody */
Town survey(State &s) {
  Town t;
  t.all = population(s), t.fresh = newcomers(s), t.want = wanting(s), t.offer = offer(s, t.want, t.want), t.lowCoal = coalShort(s, t.want[Appliances]), t.sootAt = smokeAt(s), t.soot = smoke(s);
  t.streets = neighbours(s);
  if (!s.plan()) t.gap = gini(s);
  else t.idleCash = idleCash(s), t.favours = favours(s);
  for (const std::string d : {"harbour", "old", "quarry"}) t.at[d] = {0, homes(s, d), camps(s, d), static_cast<double>(count(s, "park", d))};
  t.clinicsEast = count(s, "clinic", "quarry"), t.clinicsAll = count(s, "clinic"), t.schoolsEast = count(s, "school", "quarry"), t.schoolsAll = count(s, "school"), t.halls = count(s, "hall");
  t.smallClasses = care(s), t.taught = lessons(s);
  if (!s.houses) {
    for (const auto &g : s.groups) {
      const std::string d = profile(g.id).home;
      t.at[d].here += g.n, t.sick[d == "quarry"] += g.n, t.pupils[d == "quarry"] += kidsOf(g, 6, 14);
    }
    return t;
  }
  for (const auto &h : s.houses->list) {
    const std::string d = district(s, h);
    t.at[d].here += space(h), t.sick[d == "quarry"]++;
    for (const int age : h.kids) t.pupils[d == "quarry"] += age >= 6 && age < 14;
    if (const char *own = h.kind->work; !h.work.empty() && h.work != own) t.elsewhere[own]++;
  }
  if (s.plan()) {
    for (const auto &h : hands(s)) if (h.first == "service") t.service = h.second;
    for (const auto &g : s.groups) if (const char *work = profile(g.id).work; !t.away.count(work)) t.away[work] = sentAway(s, work); // after hands(), which tidies up the shifts
  }
  if (s.stores) t.carts = carts(s), t.strain = cartStrain(s);
  if (!s.map) return t;
  for (const auto &l : s.lots) if (l.on) for (const auto &[kind, list] : {std::pair{"clinic", &t.clinics}, {"school", &t.schools}, {"park", &t.parks}}) if (l.kind == kind) list->push_back(l.id);
  return t;
}
/** From one home to the nearest clinic, school and park. All families in a building share these ways. */
const Town::Ways &waysFrom(const State &s, Town &t, int lot) {
  const auto known = t.ways.find(lot);
  if (known != t.ways.end()) return known->second;
  const auto near = [&](const std::vector<int> &to) { std::optional<double> best; for (const int l : to) if (const double x = minutes(s, lot, l); !best || x < *best) best = x; return best; };
  return t.ways[lot] = {near(t.clinics), near(t.schools), near(t.parks)};
}

/** Banks, big firms and dear land. Only the capitalist side knows these. */
void capitalNeeds(const State &s, const Who &w, Losses &L) {
  if (w.owner()) {
    if (s.eco.suit) L(Work, "suit", 18);
    return;
  }
  const Bank &bank = *s.eco.bank;
  const bool credit = w.in("build") || w.in("shop"); // trades that live on credit
  L(Cost, "bigshop", std::max(0.0, s.eco.mono - 0.3) * 45, [&] { return facts({{"up", jsRound((markup(s) - 1) * 100)}}); });
  if (bank.bust != 0) L(Work, "bust", (12 + (credit ? 12 : 0)) * (bank.hit != 0 ? bank.hit : 1));
  L(Work, "squeeze", squeeze(s) * (credit ? 22 : 12));
  if (bank.bust == 0 && credit) L(Work, "tight", std::max(0.0, bank.held - 30) * 0.4, [&] { return facts({{"held", jsRound(bank.held)}}); });
  L(Home, "land", std::max(0.0, bank.land - 1.2) * 42, [&] { return facts({{"up", jsRound((bank.land - 1) * 100)}}); });
}

/** Queues, targets, flat pay and worn machines. Only the communist side knows these. */
void planNeeds(State &s, const Who &g, const Town &town, Losses &L, double net) {
  const Facts &f = s.facts;
  const Profile &p = *g.p;
  const std::string work = g.h && !g.h->work.empty() && (f.target.count(g.h->work) || f.wear.find(g.h->work) != f.wear.end()) ? g.h->work : p.work; // where it was sent
  const bool owner = p.owner(), pension = p.is("pension");
  L(Health, "cold", f.cold * 75);
  if (g.h && g.h->care) L(Cost, "ownshare", f.rule("oldshare") * OWN_SHARE, [&] { return facts({{"share", f.rule("oldshare")}}); });
  if (!owner && !pension) L(Cost, "nothing", (g.h ? clamp((g.money - 450) / 1100, 0, 1) : town.idleCash) * (g.h ? 28 : 38) * (1 - f.rule("treats") / 160), [&] { return facts({{"save", jsRound(g.money / g.n)}}); });
  if (const auto w = f.wear.find(work); w != f.wear.end()) L(Work, "worn", std::max(0.0, 65 - w->second) * 0.7, [&] { return facts({{"k", work}}); });
  if (pension) L(Work, "pension", clamp(18 + (100 - f.rule("pension")) * 0.5, 0, 60));
  else {
    const auto i = f.target.find(work);
    const double target = i != f.target.end() && i->second != 0 ? i->second : 100, wage = f.rule("wage");
    if (g.h && !owner) if (const auto x = s.planned->still.find(g.h->work); x != s.planned->still.end()) L(Work, "standstill", std::max(0.0, x->second.share - 0.1) * 27, [&] { return facts({{"k", g.h->work}, {"by", x->second.why}, {"part", jsRound(x->second.share * 100)}}); });
    L(Work, "pace", f.tired * (g.h ? 47 : 55) + std::max(0.0, target - 105) * 0.5, [&] { return facts({{"t", target}}); });
    L(Work, "flatpay", p.skilled ? std::max(0.0, 22 - f.rule("spread")) * 1.1 : 0);
    L(Work, "lowwage", std::max(0.0, 34 - wage) * 2.2, [&] { return facts({{"wage", wage}}); });
    if (!owner) {
      const double away = g.h ? town.away.find(p.work)->second : sentAway(s, p.work);
      const auto gone = town.elsewhere.find(p.work);
      const bool sent = g.h && !g.h->work.empty() && g.h->work != p.work && gone != town.elsewhere.end();
      L(Work, "moved", g.h ? (sent ? 24 * std::min(1.0, away / gone->second) : 0) : std::min(24.0, away * 0.5), [&] { return facts({{"n", away}}); });
    }
  }
  if (f.broke) L(Work, "broke", 10 + (1 - f.part) * 60);
  if (!owner) {
    double service = town.service;
    if (!g.h) for (const auto &h : hands(s)) if (h.first == "service") service = h.second;
    L(Rest, "noservice", std::max(0.0, 1 - service / (population(s) * 0.055)) * 16);
  }
  const double own = owner ? 0.25 : 1, food = f.rule("foodPrice"), cloth = f.rule("clothPrice"), rent = f.rule("rentPrice"), perks = f.rule("perks"); // officials have special shops
  // Everybody queues at the own shop. What only the carts are to blame for is felt as an empty shop.
  const auto queue = [&](const char *good, double all) { const Shelf *q = g.h ? shelfOf(s, *g.h, good) : nullptr; return q ? q->lack - q->late : all; };
  const double bread = queue("food", f.queueFood), clothes = queue("cloth", f.queueCloth);
  L(Cost, "queuefood", bread * 120 * own, [&] { return facts({{"q", jsRound(bread * 100)}}); });
  L(Cost, "queuecloth", clothes * 75 * own, [&] { return facts({{"q", jsRound(clothes * 100)}}); });
  L(Cost, "food", std::max(0.0, food * g.eats / g.n / net - 0.2) * 210, [&] { return facts({{"price", food}, {"set", 1}}); });
  if (!owner) L(Cost, "rentup", std::max(0.0, rent - 5) * 7, [&] { return facts({{"rent", rent}}); });
  L(Cost, "cloth", std::max(0.0, cloth / net - 0.24) * 170, [&] { return facts({{"price", cloth}, {"set", 1}}); });
  if (!owner && g.h) L(Faith, "favours", town.favours * (f.reformed("press") ? 45 : 30));
  if (!owner) L(Faith, "perks", perks * (f.reformed("press") ? 0.42 : 0.24));
  else L(Rest, "noperks", std::max(0.0, 40 - perks) * 0.8);
  L(Faith, "closed", f.closed ? 30 : 0);
  if (g.h && !owner) L(Cost, "dearspirits", std::max(0.0, f.rule("spirits") - 12) * 1.2, [&] { return facts({{"price", f.rule("spirits")}}); });
}

/** The share of their wishes that people cannot fulfil, and what stands in the way of each */
void wantNeeds(const State &s, const Town &town, const std::array<Supply, WANTS> &list, Losses &L) {
  double tot = 0;
  for (int k = 0; k < WANTS; k++) tot += LADDER[k].weight * list[k].want;
  if (tot <= 0) return;
  for (int k = 0; k < WANTS; k++) {
    const Supply &q = list[k];
    const WantRow &row = LADDER[k];
    const double lack = 1 - q.has;
    if (lack <= 0) continue;
    const char *why = q.works <= q.pays && q.works <= q.got ? (k == Appliances && town.lowCoal ? "nocoal" : row.noWorks) : q.got < q.pays ? row.noGoods : row.dear;
    L(More, why, (100 * row.weight * q.want * lack) / tot, [&] {
      return facts({{"k", row.name}, {"plan", s.plan()}, {"want", jsRound(q.want * 100)}, {"has", jsRound(q.has * 100)}, {"power", s.facts.power}, {"tar", s.facts.rule("tarGoods")}});
    });
  }
}
void learnNeeds(const State &s, const Town &town, Losses &L) {
  L(Learning, "crowdedclass", std::max(0.0, 1 - town.smallClasses) * 9, [&] { return facts({{"p", s.facts.rule("primary")}}); });
  L(Learning, "untaught", std::max(0.0, 0.6 - s.learn.known) * 65 * clamp(1.25 * (1 - town.taught), 0, 1), [&] { return facts({{"v", jsRound(s.learn.known * 100)}}); });
  L(Learning, "nodegree", clamp((s.week - 240) * 0.016, 0, 14) * (1 - clamp(s.facts.rule("university") / 60, 0, 1)));
}
} // namespace

double idleCash(const State &s) {
  double t = 0;
  for (const auto &g : s.groups) t += s.eco.money.at(g.id);
  return clamp((t / population(s) - 450) / 1100, 0, 1);
}

double income(const State &s, const Who &w) {
  const Profile &p = *w.p;
  if (s.plan()) return s.facts.pay.at(p.id);
  if (w.h && w.h->job == Job::Factory) if (const Industry *x = findIndustry(w.h->work)) return x->wage;
  if (w.h && w.h->job != Job::Own && w.h->job != Job::Idle) return w.h->job == Job::Service ? 42 : 44;
  return p.is("pension") ? 29 * (0.4 + (0.6 * s.facts.rule("pension")) / 100) : p.owner() ? 90 : s.facts.wage.at(p.work);
}

std::vector<std::pair<std::string, double>> hands(State &s) { return hands(s, s.facts.shift); }
std::vector<std::pair<std::string, double>> hands(const State &s, std::vector<std::pair<std::string, double>> &shift) {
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
  for (const auto &g : everybody(s))
    own.emplace_back(g.n, 48 * income(s, g) * (1 - (g.out / g.n) * (1 - s.facts.rule("dole") / 100)) + (2 * g.money) / g.n);
  std::stable_sort(own.begin(), own.end(), [](const auto &a, const auto &b) { return a.second < b.second; });
  double n = 0, all = 0, below = 0, area = 0;
  for (const auto &o : own) n += o.first, all += o.first * o.second;
  for (const auto &[k, v] : own) {
    area += k * (2 * below + k * v);
    below += k * v;
  }
  return clamp(1 - area / (n * all), 0, 1);
}

namespace {
/** What lies behind a way, for the sentence and for the remedies */
void reach(const State &s, Town &town, const Who &w, const Supply &car, Losses &L) {
  const Facts &f = s.facts;
  const int home = homeLot(s, *w.h);
  if (home < 0 || !s.map) return;
  const double ride = f.linked() ? 1 - 0.6 * car.want * car.has : 1; // a car helps, but it does not swim
  const bool off = f.tram && s.lot(home)->land && !f.line(s.lot(home)->d); // the tram stops before it gets here
  const auto way = [&](const char *why, std::optional<double> m, double loss, Need need = Reach) {
    if (m) L(need, why, loss * ride, [&] { return facts({{"min", jsRound(*m)}, {"d", w.d}, {"cut", !f.linked()}, {"tram", f.tram}, {"off", off}}); });
  };
  const auto &x = waysFrom(s, town, home);
  const auto over = [](std::optional<double> m) { return m ? std::max(0.0, *m - EASY) : 0; };
  const auto work = commute(s, *w.h);
  way("waywork", work, over(work) * TO_WORK);
  way("wayrest", work, TIRED * over(work) / (over(work) + HALFWAY), Rest); // the same way takes the evening, too
  way("wayclinic", x.clinic, over(x.clinic) * TO_CLINIC);
  if (std::any_of(w.h->kids.begin(), w.h->kids.end(), [](int age) { return age >= 6 && age < 14; })) way("wayschool", x.school, over(x.school) * TO_SCHOOL);
  if (!w.owner()) way("waypark", x.park, over(x.park) * TO_PARK);
}
/** Goods that lie in town, but not in the own shop. On the capitalist side also what is missing altogether: there it shows as empty shelves, not as a queue. */
void shelves(const State &s, const Town &town, const Who &w, Losses &L) {
  double loss = 0, most = 0, short_ = 0;
  const char *worst = "";
  for (const auto &[good, each] : {std::pair{"food", 120.0}, {"cloth", 75.0}, {"tea", 25.0}}) {
    const Shelf *q = shelfOf(s, *w.h, good);
    if (!q) continue;
    const double x = (s.plan() ? q->late : q->lack) * each;
    loss += x;
    if (x > most) most = x, worst = good, short_ = q->lack;
  }
  L(Cost, "emptyshop", loss * (w.owner() ? 0.25 : 1), [&] { return facts({{"good", worst}, {"short", jsRound(short_ * 100)}, {"cut", !s.facts.linked()}, {"roads", jsRound(s.facts.roads)}, {"carts", jsRound(town.carts)}, {"strain", jsRound(town.strain * 100)}}); });
}
/** What one household lacks at home. A home of its own, tents or nothing, and what it owes. */
void housed(const State &s, const Who &w, Losses &L, double lacking, double living, double cap, double pays, double meal) {
  const Household &h = *w.h;
  const std::string d = w.d;
  if (h.home < 0 && !h.camp.empty()) return L(Home, "tents", 70, [&] { return facts({{"d", d}, {"left", s.facts.camp.at(d)}}); });
  if (h.home < 0 && h.barred) return L(Home, "evicted", 95, [&] { return facts({{"d", d}, {"left", h.barred}}); });
  if (h.care == 2) return; // comfortable, and dear
  if (h.care) return L(Home, "oldhome", 18);
  if (h.with) return L(Home, "withkin", 30);
  if (h.guest) L(Home, "lodger", std::min(34.0, 14.0 + 5 * static_cast<double>(h.kids.size())), [&] { return facts({{"kids", static_cast<int>(h.kids.size())}}); });
  if (h.home < 0) return L(Home, "nohome", 90, [&] { return facts({{"d", d}, {"short", lacking}, {"cap", cap}, {"living", living}}); });
  L(Home, s.plan() ? "list" : "crowded", std::min(60.0, (lacking / living) * 170) * (allotment(s) == ByWait ? 0.65 : 1), [&] { return facts({{"short", lacking}, {"d", d}, {"cap", cap}, {"living", living}, {"fresh", newcomers(s)}}); });
  const double rent = rentOf(s, h), most = s.facts.rent.at(d); // near: the place makes it dear, not the shortage
  L(Home, "rent", std::max(0.0, rent / pays - 0.22) * 170, [&] { return facts({{"rent", rent}, {"d", d}, {"near", rent > most * 1.1}}); });
  // The fear of losing the home shrinks as soon as the money suffices again
  const double left = pays - meal - s.facts.priceCloth * 0.9 - 4.6;
  if (h.owes > 0) L(Home, "arrears", 55 * std::min(1.0, h.owes / (12 * rent)) * clamp(1 - left / rent, 0.4, 1), [&] { return facts({{"owes", jsRound(h.owes)}, {"rent", rent}}); });
}

Feelings feel(State &s, Town &town, const Who &g, bool words = true) {
  Feelings out;
  Losses L{out, words};
  const auto has = supply(s, g, town.offer);
  const Facts &f = s.facts;
  const Profile &p = *g.p;
  const std::string d = g.d;
  const bool east = d == "quarry", cut = !f.linked(), plan = s.plan(), owner = p.owner(), pension = p.is("pension");
  const Town::Place &place = town.at.at(d);
  const double all = town.all, here = place.here, fresh = town.fresh;
  // Grown children who wait for a home of their own count as well, two to a household
  const double living = here + jsRound(((s.young / 2.0) * here) / all), cap = place.homes, lacking = std::max(0.0, living - cap),
               net = income(s, g) * (1 - (plan ? 0 : f.rule("tax") / 100)), idle = g.out / g.n,
               meal = plan || (g.h && g.h->care) ? 0 : ((f.priceFood * g.eats) / g.n) * (1 - f.rule("bread") / 100), pays = plan ? net : net * (1 - idle) + ((income(s, g) * f.rule("dole")) / 100) * idle + (g.h && pension ? fromNest(*g.h) : 0);
  if (g.h && !owner) housed(s, g, L, lacking, living, cap, pays, meal);
  else if (!owner) {
    L(Home, plan ? "list" : "crowded", std::min(75.0, (lacking / living) * 230), [&] { return facts({{"short", lacking}, {"d", d}, {"cap", cap}, {"living", living}, {"fresh", fresh}}); });
    L(Home, "tents", (clamp(living - cap + place.tents, 0, place.tents) / living) * 90, [&] { return facts({{"d", d}, {"left", f.camp.at(d)}}); });
    L(Home, "rent", std::max(0.0, f.rent.at(d) / net - 0.22) * 170, [&] { return facts({{"rent", f.rent.at(d)}, {"d", d}}); });
  }
  if (plan) planNeeds(s, g, town, L, net);
  else {
    if (pension) L(Work, "pension", clamp(18 + (100 - f.rule("pension")) * 0.5, 0, 60));
    else if (owner) L(Work, "profit", s.eco.money.at("mill") < 9000 ? 45 : s.mill.jobs < s.mill.cap * 0.6 ? 25 : 0);
    else {
      L(Work, "idle", idle * 105 + (idle > 0.02 ? 8 : 0), [&] { return facts({{"out", g.out}, {"n", g.n}, {"at", p.work}, {"cut", cut}, {"share", s.mill.share}, {"modern", s.mill.modern}}); });
      if (g.in("farm")) L(Work, "cheapfood", (1 - f.priceOwnFood) * 90);
    }
    if (f.broke) L(Work, "broke", (pension || g.in("state") ? 90 : 44) * (1 - f.part));
    if (f.strike && g.in(f.strike->at.c_str())) L(Work, "strike", 40, [&] { return facts({{"left", f.strike->left}}); });
    L(Work, "tax", std::max(0.0, f.rule("tax") - 16) * 1.4, [&] { return facts({{"tax", f.rule("tax")}}); });
    if (g.h && g.h->care == 2) {} // the fee covers what they need
    else if (g.h && g.h->care) L(Cost, "ownshare", f.rule("oldshare") * OWN_SHARE, [&] { return facts({{"share", f.rule("oldshare")}}); });
    else L(Cost, "cloth", std::max(0.0, (f.priceCloth * 0.9) / pays - 0.14) * 210, [&] { return facts({{"price", f.priceCloth}, {"tariff", f.rule("tariff")}, {"jobs", s.mill.jobs}, {"modern", s.mill.modern}}); });
    L(Cost, "food", std::max(0.0, meal / pays - 0.14) * 210, [&] { return facts({{"price", meal}}); });
    capitalNeeds(s, g, L);
    if (!owner) {
      const double gap = town.gap;
      L(Cost, "dear", std::max(0.0, f.rule("tarGoods") - 20) * 0.32, [&] { return facts({{"t", f.rule("tarGoods")}}); });
      L(Faith, "unfair", std::max(0.0, gap - (g.h ? GAP : 0.3)) * 110, [&] { return facts({{"gap", jsRound(gap * 100)}}); });
    } else if (f.rule("wealth") != 0) L(Work, "wealthtax", f.rule("wealth") * 0.9, [&] { return facts({{"rate", f.rule("wealth")}}); });
  }
  // A clinic serves households, a school serves children of school age. Without a bridge each bank has only its own.
  const int kids = g.kids;
  for (const bool clinic : {true, false}) {
    const Need k = clinic ? Health : Learning;
    const double tent = clinic && f.ward != 0 ? 1 : 0, total = clinic ? town.clinicsAll : town.schoolsAll, there = (clinic ? town.clinicsEast : town.schoolsEast) + tent, west = total - there + 2 * tent, serves = clinic ? CLINIC : SCHOOL_SIZE;
    const auto need = [&](int bank) { // -1: both, 0: west, 1: east
      const double *who = clinic ? town.sick : town.pupils, n = bank < 0 ? who[0] + who[1] : who[bank];
      return clinic ? n : std::max(1.0, n);
    };
    const double mine = cut ? ((east ? there : west) * serves) / need(east) : ((total + tent) * serves) / need(-1);
    if (cut && east && there == 0) L(k, clinic ? "noclinicfar" : "noschoolfar", f.ferry2 ? 32 : 62, [&] { return facts({{"d", d}}); });
    else if (clinic || kids || g.h) L(k, clinic ? "noclinic" : "noschool", std::max(0.0, 1 - mine) * 90, [&] { return facts({{"d", d}, {"serve", jsRound(std::min(1.0, mine) * 100)}, {"fresh", fresh}}); });
    if (!clinic && (kids || g.h)) learnNeeds(s, town, L);
  }
  if (f.fever != 0) L(Health, "fever", std::min(45.0, f.fever * 3));
  if (g.h && g.h->worn > 0) L(Health, "drink", drinking(*g.h), [&] { return plan ? facts({{"by", thirst(s, *g.h).most()}, {"price", f.rule("spirits")}, {"idle", false}}) : facts({{"weeks", g.h->weeks}, {"idle", g.h->job == Job::Idle}}); });
  if (g.h) shelves(s, town, g, L);
  if (g.h && s.stores) {
    const auto near = [&] { const auto x = town.streets.find(shopOf(s, *g.h)); const Street none; const Street &y = x == town.streets.end() ? none : x->second; return facts({{"d", d}, {"worn", y.worn}, {"n", y.n}, {"shut", jsRound(shuttered(s, *g.h) * 100)}}); };
    L(Rest, "unsafe", unsafe(s, *g.h), near);
    if (f.rule("patrol") > 0) { const auto x = town.streets.find(shopOf(s, *g.h)); L(Faith, "watched", watched(s, *g.h, x == town.streets.end() ? Street{} : x->second), [&] { return facts({{"d", d}, {"stopped", g.h->worn > 25}}); }); }
    if (!plan) {
      L(Cost, "shutters", missed(s, *g.h), near);
      const auto x = town.streets.find(shopOf(s, *g.h));
      if (x != town.streets.end()) L(Faith, "ignored", ignored(s, *g.h, x->second), [&] { return facts({{"d", d}, {"worn", x->second.out}, {"n", x->second.n}, {"help", jsRound(x->second.help * 100)}}); });
    }
  }
  if (g.h) reach(s, town, g, has[Cars], L);
  else if (cut) L(Reach, f.open ? "bridgeshut" : "ferry", (east ? 62 : 14) * (f.ferry2 ? 0.42 : 1), [&] { return facts({{"two", f.ferry2}}); });
  else if (!f.tram) L(Reach, "far", (east ? 18 : 9) * (1 - 0.6 * f.drive));
  L(Reach, "roads", std::max(0.0, 85 - f.roads) * 1.1, [&] { return facts({{"roads", jsRound(f.roads)}}); });
  if (f.roadShut != 0) L(Reach, "roadshut", 25);
  L(Faith, "nohall", std::max(0.0, 1 - (town.halls * HALL) / all) * 95);
  const double green = place.parks;
  L(Rest, green != 0 ? "fullpark" : "nopark", std::max(0.0, 1 - (green * PARK) / living) * 36, [&] { return facts({{"d", d}, {"living", living}, {"room", green * PARK}, {"fresh", fresh}}); });
  wantNeeds(s, town, has, L);
  if (east && !f.clean) L(Rest, "smoke", 14);
  if (f.power != 0 && !f.clean && d == town.sootAt) L(Rest, "coalsmoke", town.soot);
  if (d == "harbour" && !f.clean && std::any_of(s.firms.begin(), s.firms.end(), [](const Firm &x) { return x.k == "cannery" && x.hands; })) L(Rest, "smell", 16);

  double pains = 0, cares = 0, most = -1e300;
  for (int k = 0; k < NEEDS; k++) {
    NeedState &r = out.list[k];
    std::stable_sort(r.parts.begin(), r.parts.end(), [](const Reason &a, const Reason &b) { return a.loss > b.loss; });
    double lost = L.sum[k];
    for (const auto &x : r.parts) lost += x.loss;
    r.value = clamp(100 - lost, 0, 100);
    r.care = k == More ? weight(s, g) : k == Learning && g.h && !kids ? p.care[k] * NO_KIDS : p.care[k];
    r.pain = (100 - r.value) * r.care;
    pains += r.pain;
    cares += r.care;
    most = std::max(most, r.pain);
  }
  out.mood = clamp(100 - (0.62 * pains) / cares - (0.36 * most) / 1.4, 0, 100);
  return out;
}
/** One reason of a group in one district: what its households lose there together, and the facts of the one that feels it most */
struct Spot { std::string d; double loss, most; Json facts; };
/** What the households of a group lack on average. The facts come from the district where the group loses most, and there from the household that feels it most. */
Feelings together(State &s, Town &town, const std::string &group, bool words) {
  Feelings out;
  int n = 0;
  const Profile *kind = &profile(group);
  std::array<std::vector<std::vector<Spot>>, NEEDS> spots; // for each reason, in the order of parts
  for (const auto &h : s.houses->list) {
    if (h.kind != kind) continue;
    n++;
    const Feelings f = feel(s, town, whoIs(s, h), words);
    out.mood += f.mood;
    for (int k = 0; k < NEEDS; k++) {
      NeedState &r = out.list[k];
      if (n == 1) r.value = r.care = 0;
      r.value += f.list[k].value, r.care += f.list[k].care, r.pain += f.list[k].pain;
      for (const auto &x : f.list[k].parts) {
        // The same reason about the same thing. k: a good or a firm
        const auto about = [](const Reason &y) { const Json *what = y.facts.find("k"); return what ? what->text() : std::string(); };
        const auto at = std::find_if(r.parts.begin(), r.parts.end(), [&](const Reason &y) { return std::string_view(y.why) == x.why && about(y) == about(x); });
        const size_t i = static_cast<size_t>(at - r.parts.begin());
        if (at == r.parts.end()) r.parts.push_back(x), r.parts.back().hit = 1, spots[k].emplace_back();
        else at->loss += x.loss, at->hit++;
        const Json *where = x.facts.find("d");
        const std::string d = where ? where->text() : std::string();
        auto &list = spots[k][i];
        const auto spot = std::find_if(list.begin(), list.end(), [&](const Spot &y) { return y.d == d; });
        if (spot == list.end()) { list.push_back({d, x.loss, x.loss, x.facts}); continue; }
        spot->loss += x.loss;
        if (x.loss > spot->most) spot->most = x.loss, spot->facts = x.facts;
      }
    }
  }
  if (!n) return out;
  out.mood /= n;
  for (int k = 0; k < NEEDS; k++) {
    for (size_t i = 0; i < spots[k].size(); i++) {
      auto &list = spots[k][i];
      const auto top = std::max_element(list.begin(), list.end(), [](const Spot &a, const Spot &b) { return a.loss < b.loss; });
      out.list[k].parts[i].facts = std::move(top->facts), out.list[k].parts[i].most = top->most;
    }
  }
  for (auto &r : out.list) {
    r.value /= n, r.care /= n, r.pain /= n;
    for (auto &x : r.parts) x.loss /= n;
    r.parts.erase(std::remove_if(r.parts.begin(), r.parts.end(), [](const Reason &x) { return x.loss <= 0.5; }), r.parts.end());
    std::stable_sort(r.parts.begin(), r.parts.end(), [](const Reason &a, const Reason &b) { return a.loss > b.loss; });
  }
  return out;
}
} // namespace
Feelings needs(State &s, const Group &g, bool words) {
  Town town = survey(s);
  return s.houses ? together(s, town, g.id, words) : feel(s, town, whoIs(s, g));
}
std::vector<Feelings> allNeeds(State &s, bool words) {
  Town town = survey(s);
  std::vector<Feelings> out;
  for (const auto &g : s.groups) out.push_back(s.houses ? together(s, town, g.id, words) : feel(s, town, whoIs(s, g)));
  return out;
}
Feelings needs(State &s, const Household &h, bool words) {
  Town town = survey(s);
  return feel(s, town, whoIs(s, h), words);
}
std::vector<Feelings> eachNeeds(State &s) {
  Town town = survey(s);
  std::vector<Feelings> out;
  if (s.houses) for (const auto &h : s.houses->list) out.push_back(feel(s, town, whoIs(s, h)));
  return out;
}
std::vector<int> worst(const Feelings &f) {
  std::vector<int> out;
  for (int k = 0; k < NEEDS; k++) if (!f.list[k].parts.empty()) out.push_back(k);
  std::stable_sort(out.begin(), out.end(), [&](int a, int b) { return f.list[a].pain > f.list[b].pain; });
  return out;
}
void measure(State &s) {
  Town town = survey(s);
  if (s.houses) for (auto &h : s.houses->list) h.mood = fine(feel(s, town, whoIs(s, h), false).mood);
  else for (auto &g : s.groups) g.mood = feel(s, town, whoIs(s, g)).mood;
  average(s);
}

Json Feelings::write() const {
  Json j = Json::object(), rows = Json::array();
  for (int k = 0; k < NEEDS; k++) {
    Json r = Json::object(), parts = Json::array();
    for (const auto &x : list[k].parts) {
      parts.items.push_back(facts({{"why", x.why}, {"loss", x.loss}, {"v", x.facts}}));
      if (x.hit) parts.items.back()["hit"] = x.hit;
    }
    r["k"] = NEED_NAMES[k]; r["v"] = list[k].value; r["c"] = list[k].care; r["parts"] = std::move(parts); r["pain"] = list[k].pain;
    rows.items.push_back(std::move(r));
  }
  j["list"] = std::move(rows);
  j["mood"] = mood;
  return j;
}
} // namespace commcap
