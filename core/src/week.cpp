#include "week.hpp"
#include "retire.hpp"
#include "site.hpp"
#include "electric.hpp"
#include "govern.hpp"
#include "arrivals.hpp"
#include "bank.hpp"
#include "deals.hpp"
#include "firms.hpp"
#include "hardship.hpp"
#include "land.hpp"
#include "kin.hpp"
#include "learning.hpp"
#include "ledger.hpp"
#include "loans.hpp"
#include "needs.hpp"
#include "people.hpp"
#include "planning.hpp"
#include "politics.hpp"
#include "prices.hpp"
#include "profile.hpp"
#include "questions.hpp"
#include "street.hpp"
#include "wants.hpp"
#include "works.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr double RELIEF_WAGE = 36, RELIEF_TOOLS = 24, RELIEF_ROADS = 0.004; // public works: a week's wage, tools and stone for each of them, and what each mends
constexpr int RELIEF_BACK = 2;  // people who go back to their own trade in one week
constexpr int RELIEF_HIRES = 5; // people who can start or have to go in one week
constexpr double LIMIT_DEBT = -8000, WORLD_CLOTH = 6.3, BRICK = 96, STATE_WAGE = 48, REPAIRS = 2.2, FEES = 2.4; // what a household pays each week for repairs, clinics and schools
constexpr double LATE = 4;                // weeks of rent when neighbours hear of it
constexpr int BARRED = 24;                // weeks until an owner lets to such a family again
std::vector<Group *> workers(State &s, const char *work) {
  std::vector<Group *> o;
  for (auto &g : s.groups) if (profile(g.id).is(work)) o.push_back(&g);
  return o;
}
/** Those of a trade who still work in it */
int stayed(const std::vector<Group *> &list) { int n = 0; for (const auto *g : list) n += g->n - g->moved; return n; }
/** Shares the jobs of a trade among its groups. Whoever gets none is out of work. */
void share(const std::vector<Group *> &list, double jobs) {
  double left = clamp(jobs, 0, stayed(list));
  const double all = std::max(1, stayed(list));
  for (size_t i = 0; i < list.size(); i++) {
    Group &g = *list[i];
    const double own = g.n - g.moved, k = std::min(own, i + 1 == list.size() ? left : jsRound((jobs * own) / all));
    left -= k;
    g.out = static_cast<int>(own - k);
  }
}
bool striking(const State &s, const char *at) { return s.facts.strike && s.facts.strike->at == at; }
double pays(State &s, const std::string &from, const std::string &to, double x, const char *why = nullptr) { return pay(s, from, to, std::min(s.eco.money.at(from), x), why); }
/** What everybody has saved above a sum for each household. Unequal families together have more to spare than their average. */
double above(const Who &w, double each) { return std::max(0.0, w.money - w.n * each); }

/** The rent of one household. Owners pay none, and without a home there is none. */
double rentDue(const State &s, const Who &w) { return w.owner() || w.h->home < 0 || w.h->with || w.h->care ? 0 : rentOf(s, *w.h); }

/** The sawmill of a town up the river. It hires while a load earns more than the wage. */
void sawmill(State &s) {
  Mill &m = s.mill;
  Economy &e = s.eco;
  const double wage = s.facts.wage.at("mill"), each = SAWN * m.skill * reading(s) * (1 + 0.45 * m.level * loomFit(s) * powered(s)), crew = stayed(workers(s, "mill"));
  m.price = wage / each * (e.aid != 0 ? 0.84 : 1); // what a load costs to make
  s.local->rest += striking(s, "mill") ? 0 : m.jobs * each;
  const double n = std::floor(s.local->rest);
  s.local->rest -= n;
  stack(s, n);
  const double most = std::min(m.cap, crew), want = std::min(std::ceil(most * clamp((s.local->timber / m.price - 0.6) / 0.4, 0, 1)), e.money.at("mill") < 1500 ? std::floor(m.jobs * 0.9) : most);
  m.jobs = m.jobs > want ? std::max(want, m.jobs - std::max(1.0, jsRound(m.jobs * 0.045))) : std::min(want, m.jobs + 1);
  if (e.aid != 0) pay(s, "state", "mill", 260, "Help for the mill");
  pay(s, "mill", "state", std::min(e.money.at("mill"), jsRound(millWatts(s) * workShare(s) * WATT_PRICE)), "Electric power sold");
}
/** The mill against the ships. Smaller mills cost more per piece, so losses feed on themselves. Adds to the ships of this week. */
double cloth(State &s, double n, double ships) {
  Facts &f = s.facts;
  Economy &e = s.eco;
  Mill &m = s.mill;
  const bool up = inland(s); // no loom here: all cloth comes over the way from the port
  const double hands = m.cap, tariff = f.rule("tariff");
  m.grip = clamp(m.grip.value_or(0) + (m.jobs < 25 ? 0.004 : -0.002), 0, 0.45);
  // Foreign mills keep improving, about 5% a year, so a mill that stands still falls behind
  const double ahead = 1 / (1 + std::max(0.0, static_cast<double>(s.week) / YEAR - 0.8) * 0.06);
  e.world = (1 + *m.grip) * ahead * (f.dump != 0 ? 0.7 : 1);
  const double crew = stayed(workers(s, "mill")), out = 5 * (0.7 + 0.3 * (m.jobs / hands)) * m.skill * reading(s) * (1 + (1.45 - 1) * m.level * loomFit(s) * powered(s));
  const double cost = (f.wage.at("mill") / std::max(1.0, out)) * 1.04 * (e.aid != 0 ? 0.84 : 1), abroad = WORLD_CLOTH * e.world * (1 + tariff / 100);
  const double q = cost / abroad, q6 = q * q * q * q * q * q * 0.065, part = clamp(q6 / (1 + q6), 0.03, 0.97);
  m.share += (part - m.share) * 0.12;
  if (!up) m.price = cost;
  const double short_ = up ? 1 - std::min(1.0, e.goods.at("cloth") / std::max(1.0, n)) : 0; // empty shelves make it dear
  f.priceCloth += ((up ? s.local->cloth * 1.12 * markup(s) * (1 + 0.6 * short_) : (cost * (1 - m.share) + abroad * m.share) * 1.12 * markup(s)) - f.priceCloth) * 0.2;
  const double demand = jsRound(n * clamp(1.4 - f.priceCloth * 0.031, 0.5, 1.15)), foreign = up ? 0 : std::floor(demand * m.share);
  double contract = 0;
  for (const auto &d : e.deals) if (d.give == "cloth") contract += d.amount / 4;
  contract = jsRound(contract) + (e.sell["cloth"] ? 40 : 0);
  if (up) sawmill(s), s.local->order = std::max(0.0, demand + std::floor((2 * demand - e.goods.at("cloth")) * 0.3));
  else make(s, "cloth", striking(s, "mill") ? 0 : std::floor(m.jobs * out), "mill");
  // With places, shops see their empty shelves and order the rest abroad. It arrives for next week.
  const double extra = s.stores && !f.quarantine && !up ? std::max(0.0, demand - (e.goods.at("cloth") + foreign - demand)) : 0, shipped = foreign + extra;
  make(s, "cloth", shipped);
  double mouths = 0;
  for (const auto &g : s.groups) mouths += eats(g);
  if (s.stores) {
    customers(s, "cloth", demand, [](const Who &w) { return w.n; });
    customers(s, "food", jsRound(mouths), [](const Who &w) { return w.eats; });
    haul(s);
  }
  const double store = e.goods.at("cloth");
  if (!up) {
  m.need = demand - foreign + contract + (s.local ? s.local->asked : 0) + 14 + (store < 500 ? 25 : store > 1100 ? -30 : 0);
  if (e.bank->bust) m.need *= 1 - 0.14 * (e.bank->hit != 0 ? e.bank->hit : 1); // nobody orders on credit in a crisis
  else m.need *= 1 - 0.08 * std::min(1.0, squeeze(s));
  const double want = clamp(std::ceil(m.need / std::max(1.0, out)), 0, e.money.at("mill") < 1500 ? std::floor(m.jobs * 0.9) : std::min(hands, crew));
  m.jobs = m.jobs > want ? std::max(want, m.jobs - std::max(1.0, jsRound(m.jobs * 0.045))) : std::min(want, m.jobs + 1);
  }
  millConfidence(s);
  if (e.aid != 0 && !up) pay(s, "state", "mill", 260, "Help for the mill");
  if (!up) pay(s, "mill", "state", std::min(e.money.at("mill"), jsRound(millWatts(s) * workShare(s) * WATT_PRICE)), "Electric power sold");
  if (e.sell["cloth"] && !up) ships += exportSale(s, "cloth", clamp(e.goods.at("cloth") - 300, 0, 40));
  // How skilled the crew can become depends on training and on new ideas
  const double top = 1 + (count(s, "vocational") ? 0.12 * skillFit(s) : 0) + ideas(s);
  m.skill = clamp(m.skill + clamp(top - m.skill, -0.002, (m.jobs < (up ? 15 : 45) ? -0.0016 : 0.0008) + 0.0012 * training(s)), 0.7, 1.22);
  // Customers pay the shops, the shops pay the makers, the makers pay their people
  const double sold = s.stores ? counter(s, "cloth") : use(s, "cloth", demand), food = s.stores ? counter(s, "food") : use(s, "food", jsRound(mouths));
  // With places, everybody pays for what the own shop had
  const auto clothes = [&](const Who &w) { return (s.stores ? demand * filled(s, *w.h, "cloth") : sold) * (w.n / n); };
  const auto bread = [&](const Who &w) { return (s.stores ? jsRound(mouths) * filled(s, *w.h, "food") : food) * w.eats / mouths; };
  if (s.houses) {
    const double part = e.money.at("state") > LIMIT_DEBT ? f.rule("bread") / 100 * f.part : 0;
    // Bread and the home come first. Whoever is short buys fewer clothes.
    collect(s, "shop", [&](const Who &w) { return std::min(clothes(w) * f.priceCloth, std::max(0.0, w.money - rentDue(s, w) - bread(w) * f.priceFood * (1 - part) - REPAIRS - FEES)); });
    pay(s, "state", "shop", food * f.priceFood * part, "Bread support");
    collect(s, "shop", [&](const Who &w) { return w.h->care ? 0 : bread(w) * f.priceFood * (1 - part); }); // the town feeds the residents of its homes
  } else for (const auto &g : s.groups) {
    pays(s, g.id, "shop", sold * (g.n / n) * f.priceCloth);
    const double bill = ((food * eats(g)) / mouths) * f.priceFood, help = e.money.at("state") > LIMIT_DEBT ? ((bill * f.rule("bread")) / 100) * f.part : 0;
    if (help != 0) pay(s, "state", "shop", help, "Bread support");
    pays(s, g.id, "shop", bill - help);
  }
  const double duty = jsRound((shipped * WORLD_CLOTH * e.world * tariff) / 100);
  pays(s, "shop", "abroad", shipped * WORLD_CLOTH * e.world);
  pays(s, "shop", "state", duty, "Cloth tariff");
  if (!up) pays(s, "shop", "mill", (sold - std::min(sold, shipped)) * cost);
  return ships + foreign;
}
/** Local farms first, the rest by ship */
double food(State &s, double n) {
  Facts &f = s.facts;
  Economy &e = s.eco;
  double ships = 0;
  const double tariff = f.rule("tarFood");
  const bool dry = f.drought != 0;
  Group &farmers = s.group("baraka");
  const double harvest = jsRound(farmers.n * 9 * (dry ? 0.45 : 1) * (s.local ? s.local->fields : 1)), near = s.local ? s.local->grain : 1;
  make(s, "food", harvest, "farm");
  const auto d = std::find_if(e.deals.begin(), e.deals.end(), [](const Deal &x) { return x.good == "food"; });
  const bool cheap = d != e.deals.end();
  const bool shared = !cheap && s.local && s.local->deal > 0; // the port has signed one, and both towns eat from it
  const double help = cheap ? 1 : shared ? s.local->reach : 0, eased = cheap ? std::min(0.45, d->size / 4 / n) : shared ? std::min(0.45, s.local->deal / 4 / (n + s.local->voters.n)) * help : 0;
  f.priceOwnFood += ((1 - eased * 0.75 + (tariff - 10) * 0.006) * near - f.priceOwnFood) * 0.06;
  const double buy = f.quarantine != 0 || (s.local && !s.local->sea) ? 0 : std::min(std::max(0.0, 1000 - e.goods.at("food")), dry ? 260.0 : 160.0);
  if (buy != 0) {
    make(s, "food", buy);
    pays(s, "shop", "abroad", buy * 10);
    pays(s, "shop", "state", (buy * 10 * tariff) / 100, "Grain tariff");
    ships += buy;
  }
  if (e.goods.at("food") > 2200) use(s, "food", e.goods.at("food") - 2200); // spoils
  f.priceFood += (8 * near * (1 - eased * 0.5) + (e.goods.at("food") < 300 ? 5 : 0) + (dry ? 5 - 3 * help : 0) + 8 * (markup(s) - 1 + (tariff - 10) * 0.005) - f.priceFood) * 0.1;
  pays(s, "shop", "farm", harvest * 6.2 * f.priceOwnFood);
  wages(s, "farm", farmers, farmers.n - farmers.out - farmers.moved, 44, By::Own);
  if (e.money.at("farm") > 5000) pay(s, "farm", "baraka", e.money.at("farm") - 5000, nullptr, By::Own);
  return ships;
}
/** Without the bridge only the ferry carries bricks, so half the kiln stands still */
double bricks(State &s) {
  Facts &f = s.facts;
  const double carry = f.linked() ? 60 : f.ferry2 ? 36 : 26, crew = stayed(workers(s, "kiln")), want = clamp(jsRound(carry / 0.5), 0, std::min(86.0, crew));
  s.kilnJobs = std::min(s.kilnJobs + clamp(want - s.kilnJobs, -4, 2), crew);
  make(s, "bricks", striking(s, "kiln") ? 0 : std::floor(s.kilnJobs * 0.5), "kiln");
  const double spare = std::max(0.0, s.eco.goods.at("bricks") - 170);
  if (spare == 0) return 0;
  use(s, "bricks", spare, "harbour");
  pay(s, "abroad", "kiln", spare * BRICK);
  return spare;
}
/** Every household pays for its own home. Whoever cannot falls behind, and after twelve unpaid weeks it loses the home. Pensioners move in with family before that, if they can. */
void rents(State &s) {
  const auto due = [&](const Who &w) { return rentDue(s, w); };
  const auto bill = [&](const Who &w) { const double x = due(w); return x + std::min(w.h->owes, x * 0.5); }; // old debts are paid back slowly
  std::vector<double> had;
  for (const auto &h : s.houses->list) had.push_back(std::min(bill(whoIs(s, h)), h.savings));
  collect(s, "owners", bill);
  int late = 0, lost = 0, moved = 0;
  std::string who;
  for (size_t i = 0; i < had.size(); i++) {
    Household &h = s.houses->list[i];
    if (h.barred) h.barred--;
    const double x = due(whoIs(s, h));
    h.owes = x == 0 ? 0 : fine(std::max(0.0, h.owes + x - had[i]));
    if (x > 0 && h.owes > x * patience(h) && (moveIn(s, h) || enterHome(s, h))) { moved++; continue; }
    if (x == 0 || h.owes <= x * LATE) continue;
    if (h.owes > x * evictedAfter(h)) {
      h.home = -1, h.owes = 0, h.barred = BARRED;
      lost++;
      who = h.group;
    } else late++;
  }
  if (late) tell(s, "late", (late == 1 ? std::string("One family is") : std::to_string(late) + " families are") + " behind with the rent and may lose their home within two months. Jobless pay, pensions or cheaper bread would help them.", "bad", {}, 24);
  if (moved) tell(s, "kin", (moved == 1 ? std::string("A pensioner has") : std::to_string(moved) + " pensioners have") + " given up their home and moved in with family or into a home for the old, because the pension did not cover the rent.", "note", "tomas", 12);
  if (lost) tell(s, "evicted", (lost == 1 ? std::string("A family has") : std::to_string(lost) + " families have") + " lost their home, because they could not pay the rent.", "bad", who, 8);
}
/** Where homes are short, rents climb, and owners build cottages if there is timber */
void housing(State &s) {
  Economy &e = s.eco;
  settle(s);
  placesWorth(s);
  if (s.houses) rents(s);
  for (const std::string d : {"harbour", "old", "quarry"}) {
    double here = 0;
    if (s.houses) for (const auto &h : s.houses->list) here += d == district(s, h) ? space(h) : 0;
    else for (const auto &g : s.groups) if (d == profile(g.id).home) here += g.n;
    here = std::max(here, 1.0);
    const double lacking = std::max(0.0, here - homes(s, d)) / here;
    double &rent = s.facts.rent.at(d);
    rent += (8 * (1 + std::min(1.1, lacking * 3)) * (1 + std::max(0.0, e.bank->land - 1) * 0.26) - rent) * 0.03;
    if (!s.houses) for (const auto &g : s.groups) if (d == profile(g.id).home && g.id != "yara") pays(s, g.id, "owners", g.n * rent);
    const auto mine = [&](const Lot &l) { return l.kind == "cottage" && l.d == d && !l.land; }; // new land has its own builders
    const auto lot = std::find_if(s.lots.begin(), s.lots.end(), [&](const Lot &l) { return mine(l) && !l.on; });
    if (!(lacking > 0.02) || lot == s.lots.end() || std::any_of(s.lots.begin(), s.lots.end(), [&](const Lot &l) { return mine(l) && l.rise.value_or(0); })) continue;
    if (!(e.money.at("owners") > 4500) || !timberFor(s, 6, 26) || e.goods.at("bricks") < 30 || s.week % 6) continue;
    pay(s, "owners", "build", 1500);
    takeTimber(s, 6, lot->id, "owners");
    use(s, "bricks", 9, lot->id);
    pay(s, "owners", "kiln", 9 * BRICK);
    lot->rise = 10;
    e.workLeft += 10 * 12;
  }
  finishCottages(s);
  if (e.money.at("owners") > 7000) {
    const double x = e.money.at("owners") - 7000;
    pay(s, "owners", "yara", x * 0.35);
    pay(s, "owners", "abroad", x * 0.25);
    pay(s, "owners", "shop", x * 0.4);
  }
}
/** The harbour, the old trades, and the public services. Returns nothing: every wage goes through pay(). */
void jobs(State &s, double ships) {
  Facts &f = s.facts;
  Economy &e = s.eco;
  pay(s, "abroad", "port", f.quarantine != 0 ? 500 : (s.pledged ? 950 : 1250) + (ships + freight(s)) * 8 + static_cast<double>(e.deals.size()) * 260);
  s.portTraffic += (ships - s.portTraffic) * 0.1;
  share(workers(s, "mill"), s.mill.jobs);
  share(workers(s, "kiln"), s.kilnJobs);
  s.portJobs += clamp(clamp(std::floor((e.money.at("port") - 3000) / 46 + 6), 20, 70) - s.portJobs, -2, 1);
  share(workers(s, "port"), std::min(s.portJobs, 44.0));
  collect(s, "build", [](const Who &w) { return w.n * REPAIRS; }); // repairs at home
  works(s);
  share(workers(s, "build"), e.buildJobs);
  for (const char *w : {"mill", "kiln", "port", "build"}) {
    if (striking(s, w)) continue;
    const auto crew = workers(s, w);
    double due = 0;
    for (const Group *g : crew) due += (g->n - g->out - g->moved) * f.wage.at(w);
    const double part = s.houses && due > 0 ? std::min(1.0, std::max(0.0, e.money.at(w)) / due) : 1; // a short purse is shared fairly among households
    for (const Group *g : crew) wages(s, w, *g, (g->n - g->out - g->moved) * part, f.wage.at(w), By::Own);
  }
  const Group &shop = s.group("ines");
  wages(s, "shop", shop, shop.n - shop.moved - shop.out, 44, By::Own);
  // Families pay part of clinics and schools, the town the rest. Near the debt limit it pays a smaller share week by week. It never jumps.
  const double paid = f.part += (clamp(1 + (e.money.at("state") + 5000) / 6000, 0.4, 1) - f.part) * 0.3;
  f.broke = paid < 0.97;
  const double fees = collect(s, "shop", [](const Who &w) { return w.n * FEES; });
  for (const Group *g : workers(s, "state")) {
    const double w = g->n * STATE_WAGE * (1 - f.rule("tax") / 100), part = std::min({e.money.at("shop"), fees / 2, w});
    pay(s, "shop", g->id, part);
    pay(s, "state", g->id, (w - jsRound(part)) * paid, "Clinics and schools");
  }
  pay(s, "state", "tomas", ((s.group("tomas").n * 24 * f.rule("pension")) / 100) * paid, "Pensions");
  for (const std::string w : {"mill", "kiln", "port", "build", "shop"}) {
    if (!(e.money.at(w) > 15000)) continue;
    const double x = e.money.at(w) - 15000;
    const bool mill = w == "mill", own = s.stake && mill;
    pay(s, w, "yara", x * (own ? 0.1 : 0.3));
    pay(s, w, "state", x * (s.relief && mill ? 0 : own ? 0.45 : 0.2), "Tax on profits");
    pay(s, w, "abroad", x * 0.5);
  }
}
/** Public works take people at once, and send them home as fast when the money stops. Not more are counted than still do other work. */
void townJobs(State &s) {
  double &hands = s.facts.townJobs;
  const double places = s.houses ? s.facts.rule("jobs") : 0;
  if (hands == 0 && places == 0) return;
  const auto rest = [](const Group &g) { return g.moved - g.firm.value_or(0) - g.serv.value_or(0); };
  int other = 0;
  for (const auto &g : s.groups) other += std::max(0, rest(g));
  hands = std::min<double>(hands, other);
  // Ordinary work comes first: where a trade has work for all its people, a few go back to it. If it does not want them after all, they are out again and can return.
  const Group *back = nullptr;
  for (int i = 0; i < RELIEF_BACK && hands > 0; i++)
    for (auto &g : s.groups) if (rest(g) > 0 && (g.out == 0 || &g == back)) { g.moved--, g.out++, hands--, back = &g; break; }
  for (int i = 0; i < RELIEF_HIRES && hands != places; i++) {
    const bool more = hands < places;
    Group *who = nullptr;
    for (auto &g : s.groups) if (more ? g.out > 0 && &g != back && (!who || g.out > who->out) : rest(g) > 0 && (!who || rest(g) > rest(*who))) who = &g;
    if (!who) break;
    who->moved += more ? 1 : -1, who->out += more ? -1 : 1, hands += more ? 1 : -1;
  }
}
/** People who changed trades earn their wage where they are needed: in factories, small businesses, the harbour and the building yard */
void newTrades(State &s) {
  Economy &e = s.eco;
  services(s);
  e.servHands = 0;
  for (auto &g : s.groups) {
    g.serv = static_cast<int>(std::min<double>(g.moved - g.firm.value_or(0), std::floor(e.servJobs) - e.servHands));
    if (*g.serv <= 0) continue;
    e.servHands += *g.serv;
    wages(s, "service", g, *g.serv, 42, By::Service);
  }
  double town = s.facts.townJobs;
  for (const auto &g : s.groups) {
    int rest = g.moved - g.firm.value_or(0) - *g.serv;
    if (const int mine = static_cast<int>(std::min<double>(town, rest)); mine > 0) {
      pay(s, "state", g.id, mine * RELIEF_WAGE * s.facts.part, "Public works jobs", By::Other);
      pay(s, "state", "build", mine * RELIEF_TOOLS * s.facts.part, "Public works jobs");
      town -= mine, rest -= mine;
    }
    if (rest > 0) wages(s, e.money.at("port") > 6000 ? "port" : e.money.at("shop") > 5000 ? "shop" : "build", g, rest, 44, By::Other);
  }
  int want = 0, moved = 0;
  bool open = false;
  for (const auto &f : s.firms) want += f.want, open = open || f.want > f.hands;
  for (const auto &g : s.groups) moved += g.moved;
  moved -= static_cast<int>(s.facts.townJobs);
  const double vacant = clamp(s.portJobs - 44, 0, 40) + (e.money.at("shop") > 9000 ? 12 : 0) + (e.workLeft > 900 ? 10 : 0) + want + std::floor(e.servJobs);
  for (int i = 0; i < (s.facts.tram ? 2 : 1); i++) {
    if (s.week % (training(s) > 0.3 ? 1 : open ? 3 : 6) || !(moved + i < vacant)) continue;
    if (s.facts.townJobs > 0) { s.facts.townJobs--; continue; } // somebody in public works takes the place, and is not passed over
    Group *most = nullptr;
    for (auto &g : s.groups) if (g.out > 1 && !profile(g.id).is("build") && (!most || static_cast<double>(g.out) / g.n > static_cast<double>(most->out) / most->n)) most = &g;
    if (most) most->out--, most->moved++;
  }
  if (moved > vacant + 6) {
    Group &g = *std::find_if(s.groups.begin(), s.groups.end(), [](const Group &x) { return x.moved; });
    g.moved--;
    g.out++;
  }
  townJobs(s);
  for (const auto &g : s.groups) if (g.out) pay(s, "state", g.id, ((g.out * income(s, whoIs(s, g)) * s.facts.rule("dole")) / 100) * s.facts.part, "Jobless pay", By::Idle);
  // Savings above ten weeks are spent on imported extras, a little each week
  if (s.houses) for (const char *to : {"shop", "abroad"}) collect(s, to, [](const Who &w) { return above(w, 420) * 0.05; });
  else for (const auto &g : s.groups) {
    const double x = e.money.at(g.id) - g.n * 420;
    if (x <= 0) continue;
    pay(s, g.id, "shop", x * 0.05);
    pay(s, g.id, "abroad", x * 0.05);
  }
}
/** A debt nobody sees until something breaks */
void upkeep(State &s, double n) {
  Facts &f = s.facts;
  Economy &e = s.eco;
  const double keep = (f.rule("upkeep") / 100) * (f.broke ? f.part * 0.7 : 1), built = count(s, "clinic") + count(s, "school") + count(s, "vocational");
  const Bills b = bills(s);
  pay(s, "state", "build", (180 + built * 25 + f.thin * 45 + (f.open ? 90 : 0)) * keep, "Upkeep");
  e.workLeft += 3.2 * keep;
  if (const double extra = std::max(0, count(s, "clinic") - 1) * 280; extra != 0) {
    pay(s, "state", "nandi", extra * 0.8, "Clinics");
    pay(s, "state", "shop", extra * 0.2, "Clinics");
  }
  pay(s, "state", "rosa", b.primary * 0.8, "Primary schools");
  pay(s, "state", "shop", b.primary * 0.2, "Primary schools");
  pay(s, "state", "rosa", b.trades, "Vocational school");
  pay(s, "state", "abroad", b.university, "University places abroad");
  if (e.dept) pay(s, "state", "karel", 520, "Town building crew");
  if (f.tram && !f.broke) pay(s, "state", "build", 150 + 50 * lines(s), "Tram");
  if (f.ward != 0) pay(s, "state", "nandi", 90, "Clinics");
  centres(s, 1);
  careWeek(s, f.part);
  oldAgeSavings(s);
  if (const double x = patrolCost(s); x > 0) pay(s, "state", "karel", x, "Patrols");
  if (s.hard && s.week % 80 == 0) s.hard--;
  f.roads = clamp(f.roads - 0.42 - carWear(s) + 0.44 * keep + RELIEF_ROADS * f.townJobs, 0, 100);
  accidents(s, keep);
  if (e.money.at("state") < 0 && (!s.local || s.local->seat)) pay(s, "state", "abroad", (-e.money.at("state") * 0.2) / YEAR, "Interest"); // the overdraft costs 20% a year
  // A tax on fortunes is shared out among everybody else
  if (const double rate = f.rule("wealth"); rate != 0) {
    const double x = pay(s, "yara", "state", (std::max(0.0, e.money.at("yara") - 8000) * rate) / 100 / 24, "Tax on fortunes", By::Savings);
    if (x != 0) for (const auto &g : s.groups) if (g.id != "yara") pay(s, "state", g.id, (x * 0.9 * g.n) / n, "Shared out");
  }
}
void warn(State &s) {
  Facts &f = s.facts;
  const Group &a = s.group("amara");
  if (static_cast<double>(a.out) / a.n > 0.12) {
    int out = 0;
    for (const Group *g : workers(s, "mill")) out += g->out;
    tell(s, "mill", "Amara Tobin: \"They sent " + std::to_string(out) + " of us home. The cloth on the quay costs less than our thread.\"", "bad", "amara", 60);
  }
  if (s.eco.goods.at("timber") < 6 && !s.projects.empty()) tell(s, "timber", "The timber yard is empty. Building sites are waiting.", "bad", "karel", 30);
  if (f.broke) tell(s, "broke", "The overdraft is nearly used up. The town pays " + whole(jsRound(f.part * 100)) + "% of wages, pensions and jobless pay.", "bad", {}, 24);
  else if (s.eco.money.at("state") < 0) tell(s, "debt", "The town is using its overdraft, the most expensive money there is.", "bad", {}, 48);
  if (f.roads < 55) tell(s, "roads", "Jonah Reef: \"The harbour road is breaking up. Somebody will get hurt.\"", "bad", "jonah", 40);
  if (f.open && f.bridgeCond < 55) tell(s, "bridge", "Themba Nkosane: \"The bridge shakes when the carts cross.\"", "bad", "themba", 40);
}
/** What came in and went out in the last eight weeks, and in the year before */
void records(State &s) {
  Numbers &flows = s.eco.flows;
  if (s.week % 4 == 0) {
    Json row = Json::array();
    row.items = {s.week, jsRound(approval(s)), s.eco.money.at("state"), s.mill.jobs, jsRound(s.facts.priceCloth * 10) / 10};
    // For the curves: households without work, those out for over half a year, people in public works, and for each factory its people and the price of one piece
    double out = 0, far = 0;
    for (const auto &g : s.groups) out += g.out;
    if (s.houses) for (const auto &h : s.houses->list) far += h.job == Job::Idle && h.weeks > 24;
    Json firms = Json::object();
    const auto note = [&](const std::string &k, double hands, double price) { Json x = Json::array(); x.items = {hands, jsRound(price * 10) / 10}; firms[k] = std::move(x); };
    auto shifts = s.facts.shift; // counting may tidy up the shifts, so it gets a copy
    note("kiln", s.plan() ? crew(hands(s, shifts), "kiln") : s.kilnJobs, openPrice(s, "bricks", 1));
    for (const auto &x : s.firms) note(x.k, x.hands, worldPrice(s, findIndustry(x.k)->good));
    row.items.insert(row.items.end(), {Json(out), Json(far), Json(s.facts.townJobs), std::move(firms)});
    s.rest["hist"].items.push_back(std::move(row));
  }
  const auto all = [&] { Json j = Json::object(); for (const auto &x : flows) j[x.first] = x.second; return j; };
  Json &stat = s.rest["stat"], week = Json::object();
  const Json *mark = stat.find("mark");
  for (const auto &x : flows) {
    const Json *was = mark ? mark->find(x.first) : nullptr;
    if (const double v = x.second - (was ? was->number() : 0); v != 0) week[x.first] = v;
  }
  if (!stat.find("weeks")) stat["weeks"] = Json::array();
  auto &weeks = stat["weeks"].items;
  weeks.push_back(std::move(week));
  if (weeks.size() > 8) weeks.erase(weeks.begin());
  const bool year = s.week % YEAR == 0;
  stat["mark"] = year ? Json::object() : all();
  if (!year) return;
  s.rest["year"] = all();
  flows.clear();
}
void stepMarket(State &s) {
  s.week++;
  const double n = population(s); // everything this week counts the town as it was before the events
  double traffic = 0;
  events(s);
  market(s);
  worldPrices(s);
  if (s.week % 4 == 0 && s.facts.quarantine == 0) traffic += ships(s);
  countDown(s);
  if (s.facts.strike && --s.facts.strike->left <= 0) {
    s.facts.strike.reset();
    say(s, "The strike is over.");
  }
  traffic = cloth(s, n, traffic);
  traffic += food(s, n);
  localWeek(s);
  traffic += bricks(s);
  housing(s);
  jobs(s, traffic);
  industry(s);
  homeMarket(s);
  wantsWeek(s);
  newTrades(s);
  upkeep(s, n);
  bank(s);
  bigFirms(s);
  loans(s);
  peopleWeek(s);
  finishWeek(s);
}
} // namespace

void countDown(State &s) {
  Facts &f = s.facts;
  Economy &e = s.eco;
  f.counted = true;
  for (double *x : {&f.dump, &e.aid, &f.quarantine, &f.drought, &f.water, &f.ward, &f.raid}) if (*x > 0) --*x;
  f.fever = std::max(0.0, f.fever - (f.ward != 0 ? 2 : 1));
  if (f.doctors > 0) f.doctors--;
  for (size_t i = 0; i < e.shut.size();) {
    if (--e.shut[i].second > 0) { i++; continue; }
    const std::string who = e.shut[i].first;
    e.shut.erase(e.shut.begin() + static_cast<long>(i));
    say(s, partnerName(who) + " trades again.", "good");
  }
}
void finishCottages(State &s) {
  for (auto &l : s.lots) {
    if (!l.rise.value_or(0) || --*l.rise) continue;
    l.rise.reset(), l.on = s.week;
    if (l.kind == "shop" && s.stores) s.stores->near.clear(); // it may be nearer. Otherwise the customers would come only after the game is loaded again.
  }
}
double carWear(State &s) {
  s.facts.driven = true;
  s.facts.drive = driving(s);
  return s.facts.drive * 0.12;
}
void peopleWeek(State &s) {
  // Trust follows life slowly, and falls faster than it rises. Hopes rise during the first term.
  follow(s); // whoever lost or found work this week feels it now
  measure(s);
  const auto after = [&](double trust, double mood) {
    const double want = clamp(mood * 1.45 - 35 - (s.plan() ? 27 : 22) * std::min(1.0, static_cast<double>(s.week) / TERM), 0, 100);
    return clamp(trust + (want - trust) * (want < trust ? 0.034 : 0.026), 0, 100);
  };
  if (s.houses) for (auto &h : s.houses->list) h.trust = fine(after(h.trust, h.mood));
  else for (auto &g : s.groups) g.trust = after(g.trust, *g.mood);
  average(s);
  if (s.week % 8 == 0) {
    Group *sad = nullptr;
    for (auto &g : s.groups) if (g.trust < 24 && g.n > 14 && g.out && (!sad || g.trust < sad->trust)) sad = &g;
    Household *who = nullptr; // with households, the one that has suffered most
    if (s.houses) {
      for (auto &h : s.houses->list) if (h.trust < 24 && !h.speaks && (h.job == Job::Idle || h.home < 0) && s.group(h.group).n > 14 && (!who || h.trust < who->trust)) who = &h;
      sad = who ? &s.group(who->group) : nullptr;
    }
    if (sad) {
      if (who) who->leaves = true;
      if (!who || who->job == Job::Idle) sad->out--;
      leave(s, *sad);
      tell(s, "leave" + sad->id, "Families like " + fullName(sad->id) + "'s are starting to leave.", "bad", sad->id, 96);
    }
    families(s);
    // A town worth living in attracts new families too, who also need homes, schools and doctors
    const double mean = approval(s);
    const int come = mean > 60 ? 2 : mean > 52 ? 1 : mean > 44 && s.week % 16 == 0 ? 1 : 0;
    for (int i = 0; i < come; i++) {
      Group *g = opening(s, std::max(1.0, static_cast<double>(population(s)) / s.folk.start), 6); // a larger town needs more people in every trade
      if (g && next(s.rng) >= s.young / 24.0) arrive(s, *g); // the town's own grown children come first
    }
  }
  arrivals(s);
  if (s.week % YEAR == 0) birthdays(s);
  learning(s);
  if (s.week % 12 == 0) for (auto &g : s.groups) g.was = g.trust;
}
void finishWeek(State &s) {
  politics(s);
  if (!s.plan()) warn(s);
  records(s);
  if (s.week < TERM * s.term) return;
  const int v = votes(s);
  s.over = Json::object();
  s.over["votes"] = v;
  s.over["won"] = v >= 50;
  s.over["foe"] = s.foe.power;
  Json entry = s.over;
  entry["term"] = s.term;
  s.rest["past"].items.push_back(std::move(entry));
}
void step(State &s) {
  if (!s.over.isNull()) return;
  govern(s);
  s.plan() ? stepPlan(s) : stepMarket(s);
  follow(s);
  hardship(s);
  streets(s);
}
} // namespace commcap
