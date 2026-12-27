#include "week.hpp"
#include "arrivals.hpp"
#include "bank.hpp"
#include "deals.hpp"
#include "firms.hpp"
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
#include "wants.hpp"
#include "works.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr double LIMIT_DEBT = -8000, WORLD_CLOTH = 6.3, BRICK = 96, STATE_WAGE = 48;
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

/** The mill against the ships. Smaller mills cost more per piece, so losses feed on themselves. Adds to the ships of this week. */
double cloth(State &s, double n, double ships) {
  Facts &f = s.facts;
  Economy &e = s.eco;
  Mill &m = s.mill;
  const double hands = m.cap, tariff = f.rule("tariff");
  m.grip = clamp(m.grip.value_or(0) + (m.jobs < 25 ? 0.004 : -0.002), 0, 0.45);
  // Foreign mills keep improving, about 5% a year, so a mill that stands still falls behind
  const double ahead = 1 / (1 + std::max(0.0, static_cast<double>(s.week) / YEAR - 0.8) * 0.06);
  e.world = (1 + *m.grip) * ahead * (f.dump != 0 ? 0.7 : 1);
  const double crew = stayed(workers(s, "mill")), out = 5 * (0.7 + 0.3 * (m.jobs / hands)) * m.skill * reading(s) * (1 + (1.45 - 1) * m.level * loomFit(s));
  const double cost = (f.wage.at("mill") / std::max(1.0, out)) * 1.04 * (e.aid != 0 ? 0.84 : 1), abroad = WORLD_CLOTH * e.world * (1 + tariff / 100);
  const double q = cost / abroad, q6 = q * q * q * q * q * q * 0.065, part = clamp(q6 / (1 + q6), 0.03, 0.97);
  m.share += (part - m.share) * 0.12;
  m.price = cost;
  f.priceCloth += ((cost * (1 - m.share) + abroad * m.share) * 1.12 * markup(s) - f.priceCloth) * 0.2;
  const double demand = jsRound(n * clamp(1.4 - f.priceCloth * 0.031, 0.5, 1.15)), foreign = std::floor(demand * m.share);
  double contract = 0;
  for (const auto &d : e.deals) if (d.give == "cloth") contract += d.amount / 4;
  contract = jsRound(contract) + (e.sell["cloth"] ? 40 : 0);
  make(s, "cloth", striking(s, "mill") ? 0 : std::floor(m.jobs * out));
  make(s, "cloth", foreign);
  const double store = e.goods.at("cloth");
  m.need = demand - foreign + contract + 14 + (store < 500 ? 25 : store > 1100 ? -30 : 0);
  if (e.bank->bust) m.need *= 1 - 0.14 * (e.bank->hit != 0 ? e.bank->hit : 1); // nobody orders on credit in a crisis
  else m.need *= 1 - 0.08 * std::min(1.0, squeeze(s));
  const double want = clamp(std::ceil(m.need / std::max(1.0, out)), 0, e.money.at("mill") < 1500 ? std::floor(m.jobs * 0.9) : std::min(hands, crew));
  m.jobs = m.jobs > want ? std::max(want, m.jobs - std::max(1.0, jsRound(m.jobs * 0.045))) : std::min(want, m.jobs + 1);
  millConfidence(s);
  if (e.aid != 0) pay(s, "state", "mill", 260, "Help for the mill");
  if (e.sell["cloth"]) ships += exportSale(s, "cloth", clamp(e.goods.at("cloth") - 300, 0, 40));
  // How skilled the crew can become depends on training and on new ideas
  const double top = 1 + (count(s, "vocational") ? 0.12 * skillFit(s) : 0) + ideas(s);
  m.skill = clamp(m.skill + clamp(top - m.skill, -0.002, (m.jobs < 45 ? -0.0016 : 0.0008) + 0.0012 * training(s)), 0.7, 1.22);
  // Customers pay the shops, the shops pay the makers, the makers pay their people
  double mouths = 0;
  const double sold = use(s, "cloth", demand);
  for (const auto &g : s.groups) mouths += eats(g);
  const double food = use(s, "food", jsRound(mouths));
  for (const auto &g : s.groups) {
    pays(s, g.id, "shop", sold * (g.n / n) * f.priceCloth);
    const double bill = ((food * eats(g)) / mouths) * f.priceFood, help = e.money.at("state") > LIMIT_DEBT ? ((bill * f.rule("bread")) / 100) * f.part : 0;
    if (help != 0) pay(s, "state", "shop", help, "Bread support");
    pays(s, g.id, "shop", bill - help);
  }
  const double duty = jsRound((foreign * WORLD_CLOTH * e.world * tariff) / 100);
  pays(s, "shop", "abroad", foreign * WORLD_CLOTH * e.world);
  pays(s, "shop", "state", duty, "Cloth tariff");
  pays(s, "shop", "mill", (sold - std::min(sold, foreign)) * cost);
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
  const double harvest = jsRound(farmers.n * 9 * (dry ? 0.45 : 1));
  make(s, "food", harvest);
  const auto d = std::find_if(e.deals.begin(), e.deals.end(), [](const Deal &x) { return x.good == "food"; });
  const bool cheap = d != e.deals.end();
  const double eased = cheap ? std::min(0.45, d->size / 4 / n) : 0;
  f.priceOwnFood += (1 - eased * 0.75 + (tariff - 10) * 0.006 - f.priceOwnFood) * 0.06;
  const double buy = f.quarantine != 0 ? 0 : std::min(std::max(0.0, 1000 - e.goods.at("food")), dry ? 260.0 : 160.0);
  if (buy != 0) {
    make(s, "food", buy);
    pays(s, "shop", "abroad", buy * 10);
    pays(s, "shop", "state", (buy * 10 * tariff) / 100, "Grain tariff");
    ships += buy;
  }
  if (e.goods.at("food") > 2200) use(s, "food", e.goods.at("food") - 2200); // spoils
  f.priceFood += (8 * (cheap ? 1 - eased * 0.5 : 1) + (e.goods.at("food") < 300 ? 5 : 0) + (dry ? (cheap ? 2 : 5) : 0) + 8 * (markup(s) - 1 + (tariff - 10) * 0.005) - f.priceFood) * 0.1;
  pays(s, "shop", "farm", harvest * 6.2 * f.priceOwnFood);
  wages(s, "farm", farmers, farmers.n - farmers.out - farmers.moved, 44);
  if (e.money.at("farm") > 5000) pay(s, "farm", "baraka", e.money.at("farm") - 5000);
  return ships;
}
/** Without the bridge only the ferry carries bricks, so half the kiln stands still */
double bricks(State &s) {
  Facts &f = s.facts;
  const double carry = f.linked() ? 60 : f.ferry2 ? 36 : 26, crew = stayed(workers(s, "kiln")), want = clamp(jsRound(carry / 0.5), 0, std::min(86.0, crew));
  s.kilnJobs = std::min(s.kilnJobs + clamp(want - s.kilnJobs, -4, 2), crew);
  make(s, "bricks", striking(s, "kiln") ? 0 : std::floor(s.kilnJobs * 0.5));
  const double spare = std::max(0.0, s.eco.goods.at("bricks") - 170);
  if (spare == 0) return 0;
  use(s, "bricks", spare);
  pay(s, "abroad", "kiln", spare * BRICK);
  return spare;
}
/** Where homes are short, rents climb, and owners build cottages if there is timber */
void housing(State &s) {
  Economy &e = s.eco;
  for (const std::string d : {"harbour", "old", "quarry"}) {
    double here = 0;
    for (const auto &g : s.groups) if (d == profile(g.id).home) here += g.n;
    const double lacking = std::max(0.0, here - homes(s, d)) / here;
    double &rent = s.facts.rent.at(d);
    rent += (8 * (1 + std::min(1.1, lacking * 3)) * (1 + std::max(0.0, e.bank->land - 1) * 0.26) - rent) * 0.03;
    for (const auto &g : s.groups) if (d == profile(g.id).home && g.id != "yara") pays(s, g.id, "owners", g.n * rent);
    const auto mine = [&](const Lot &l) { return l.kind == "cottage" && l.d == d; };
    const auto lot = std::find_if(s.lots.begin(), s.lots.end(), [&](const Lot &l) { return mine(l) && !l.on; });
    if (!(lacking > 0.02) || lot == s.lots.end() || std::any_of(s.lots.begin(), s.lots.end(), [&](const Lot &l) { return mine(l) && l.rise.value_or(0); })) continue;
    if (!(e.money.at("owners") > 4500) || e.goods.at("timber") < 26 || e.goods.at("bricks") < 30 || s.week % 6) continue;
    pay(s, "owners", "build", 1500);
    use(s, "timber", 6);
    use(s, "bricks", 9);
    pay(s, "owners", "state", 6 * 70, "Timber sold");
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
  pay(s, "abroad", "port", f.quarantine != 0 ? 500 : (s.pledged ? 950 : 1250) + ships * 8 + static_cast<double>(e.deals.size()) * 260);
  s.portTraffic += (ships - s.portTraffic) * 0.1;
  share(workers(s, "mill"), s.mill.jobs);
  share(workers(s, "kiln"), s.kilnJobs);
  s.portJobs += clamp(clamp(std::floor((e.money.at("port") - 3000) / 46 + 6), 20, 70) - s.portJobs, -2, 1);
  share(workers(s, "port"), std::min(s.portJobs, 44.0));
  for (const auto &g : s.groups) pays(s, g.id, "build", g.n * 2.2); // repairs at home
  works(s);
  share(workers(s, "build"), e.buildJobs);
  for (const char *w : {"mill", "kiln", "port", "build"}) for (const Group *g : workers(s, w)) if (!striking(s, w)) wages(s, w, *g, g->n - g->out - g->moved, f.wage.at(w));
  const Group &shop = s.group("ines");
  wages(s, "shop", shop, shop.n - shop.moved - shop.out, 44);
  // Families pay part of clinics and schools, the town the rest. Near the debt limit it pays a smaller share week by week. It never jumps.
  const double paid = f.part += (clamp(1 + (e.money.at("state") + 5000) / 6000, 0.4, 1) - f.part) * 0.3;
  f.broke = paid < 0.97;
  double fees = 0;
  for (const auto &g : s.groups) fees += pays(s, g.id, "shop", g.n * 2.4);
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
/** People who changed trades earn their wage where they are needed: in factories, small businesses, the harbour and the building yard */
void newTrades(State &s) {
  Economy &e = s.eco;
  services(s);
  e.servHands = 0;
  for (auto &g : s.groups) {
    g.serv = static_cast<int>(std::min<double>(g.moved - g.firm.value_or(0), std::floor(e.servJobs) - e.servHands));
    if (*g.serv <= 0) continue;
    e.servHands += *g.serv;
    wages(s, "service", g, *g.serv, 42);
  }
  for (const auto &g : s.groups) {
    const int rest = g.moved - g.firm.value_or(0) - *g.serv;
    if (rest > 0) wages(s, e.money.at("port") > 6000 ? "port" : e.money.at("shop") > 5000 ? "shop" : "build", g, rest, 44);
  }
  int want = 0, moved = 0;
  bool open = false;
  for (const auto &f : s.firms) want += f.want, open = open || f.want > f.hands;
  for (const auto &g : s.groups) moved += g.moved;
  const double vacant = clamp(s.portJobs - 44, 0, 40) + (e.money.at("shop") > 9000 ? 12 : 0) + (e.workLeft > 900 ? 10 : 0) + want + std::floor(e.servJobs);
  for (int i = 0; i < (s.facts.tram ? 2 : 1); i++) {
    if (s.week % (training(s) > 0.3 ? 1 : open ? 3 : 6) || !(moved + i < vacant)) continue;
    Group *most = nullptr;
    for (auto &g : s.groups) if (g.out > 1 && !profile(g.id).is("build") && (!most || static_cast<double>(g.out) / g.n > static_cast<double>(most->out) / most->n)) most = &g;
    if (most) most->out--, most->moved++;
  }
  if (moved > vacant + 6) {
    Group &g = *std::find_if(s.groups.begin(), s.groups.end(), [](const Group &x) { return x.moved; });
    g.moved--;
    g.out++;
  }
  for (const auto &g : s.groups) if (g.out) pay(s, "state", g.id, ((g.out * income(s, g) * s.facts.rule("dole")) / 100) * s.facts.part, "Jobless pay");
  // Savings above ten weeks are spent on imported extras, a little each week
  for (const auto &g : s.groups) {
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
  if (e.dept) pay(s, "state", "karel", 520, "Works department");
  if (f.tram && !f.broke) pay(s, "state", "build", 150, "Tram");
  if (f.ward != 0) pay(s, "state", "nandi", 90, "Clinics");
  if (s.hard && s.week % 80 == 0) s.hard--;
  f.roads = clamp(f.roads - 0.42 - carWear(s) + 0.44 * keep, 0, 100);
  accidents(s, keep);
  if (e.money.at("state") < 0) pay(s, "state", "abroad", (-e.money.at("state") * 0.2) / YEAR, "Interest"); // the overdraft costs 20% a year
  // A tax on fortunes is shared out among everybody else
  if (const double rate = f.rule("wealth"); rate != 0) {
    const double x = pay(s, "yara", "state", (std::max(0.0, e.money.at("yara") - 8000) * rate) / 100 / 24, "Tax on fortunes");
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
  for (auto &l : s.lots) if (l.rise.value_or(0) && --*l.rise == 0) l.rise.reset(), l.on = s.week;
}
double carWear(State &s) {
  s.facts.driven = true;
  s.facts.drive = driving(s);
  return s.facts.drive * 0.12;
}
void peopleWeek(State &s) {
  // Trust follows life slowly, and falls faster than it rises. Hopes rise during the first term.
  measure(s);
  for (auto &g : s.groups) {
    const double want = clamp(*g.mood * 1.45 - 35 - (s.plan() ? 27 : 22) * std::min(1.0, static_cast<double>(s.week) / TERM), 0, 100);
    g.trust = clamp(g.trust + (want - g.trust) * (want < g.trust ? 0.034 : 0.026), 0, 100);
  }
  if (s.week % 8 == 0) {
    Group *sad = nullptr;
    for (auto &g : s.groups) if (g.trust < 24 && g.n > 14 && g.out && (!sad || g.trust < sad->trust)) sad = &g;
    if (sad) {
      sad->out--;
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
  if (s.foe.power) throw std::runtime_error("the opponent cannot govern in the core yet");
  s.plan() ? stepPlan(s) : stepMarket(s);
}
} // namespace commcap
