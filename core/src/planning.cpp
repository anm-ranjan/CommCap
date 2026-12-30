#include "planning.hpp"
#include "kin.hpp"
#include "allot.hpp"
#include "land.hpp"
#include "electric.hpp"
#include "deals.hpp"
#include "firms.hpp"
#include "learning.hpp"
#include "ledger.hpp"
#include "loans.hpp"
#include "needs.hpp"
#include "people.hpp"
#include "prices.hpp"
#include "profile.hpp"
#include "questions.hpp"
#include "spirits.hpp"
#include "street.hpp"
#include "wants.hpp"
#include "week.hpp"
#include "works.hpp"
#include <algorithm>
#include <cctype>

namespace commcap {
namespace {
using No = std::optional<std::string>;
struct StateFirm { std::string id, name, good; double rate, room; }; // rate: units one worker makes in a week at normal effort. room: 0 for factories, which have halls
std::string lower(std::string t) { for (auto &c : t) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c))); return t; }
/** The old trades, and a state factory for every industry */
const std::vector<StateFirm> &stateFirms() {
  static const std::vector<StateFirm> all = [] {
    std::vector<StateFirm> out = {{"farm", "Collective farm", "food", 9, 110}, {"mill", "State weaving mill", "cloth", 5.5, 120}, {"kiln", "State brickworks", "bricks", 0.5, 86}, {"build", "State building firm", "", 0, 66}, {"port", "Harbour", "", 0, 60}, {"shop", "State shops", "", 0, 60}, {"service", "Canteens, laundries and repairs", "", 0, 50}};
    for (const auto &x : INDUSTRIES) out.push_back({x.id, "State " + lower(x.name), x.good, x.rate, 0});
    return out;
  }();
  return all;
}
/** Those that make something and get a target */
const std::vector<std::string> &makers() {
  static const std::vector<std::string> all = [] { std::vector<std::string> out; for (const auto &f : stateFirms()) if (!f.good.empty()) out.push_back(f.id); return out; }();
  return all;
}
struct Reform { const char *id, *name; double party; };
constexpr Reform REFORMS[] = {{"plots", "allow private plots", 9}, {"shops", "allow small private shops", 11}, {"councils", "give workers a say", 8}, {"press", "open the press", 13}};
const char *const NAMES[] = {"Oskar Lind", "Mirela Dorn", "Tomo Hale", "Vera Pasko", "Idris Kane", "Lena Moor", "Joao Brandt", "Sela Quist", "Anton Reeve", "Dalia Fenn"};
constexpr double TIRED = 0.27, USELESS = 0.08; // work lost to tiredness and to useless savings. With households, part of both comes through drinking.
constexpr int REPAIR_MACHINES = 2;
constexpr double REPAIR_COST = 1500, PATCH = 1000;

const StateFirm *find(const std::string &k) { for (const auto &f : stateFirms()) if (k == f.id) return &f; return nullptr; }
bool targeted(const std::string &k) { return std::find(makers().begin(), makers().end(), k) != makers().end(); }
double wear(const State &s, const std::string &k) { const auto w = s.facts.wear.find(k); return w == s.facts.wear.end() ? 100 : w->second; }
bool jammed(const State &s, const std::string &k) { const auto j = s.facts.jam.find(k); return j != s.facts.jam.end() && j->second != 0; }
double loomLevel(const State &s) { return (1 + 0.45 * s.mill.level * loomFit(s) * powered(s)) * s.mill.skill; }
double take(State &s, const Group &g, double x, const char *why) { return pay(s, g.id, "state", std::min(s.eco.money.at(g.id), x), why); }
double groupsMoney(const State &s) { double t = 0; for (const auto &g : s.groups) t += s.eco.money.at(g.id); return t; }
/** What a firm is called in this town */
std::string called(const State &s, const std::string &k) { return inland(s) && k == "mill" ? "State sawmill" : inland(s) && k == "port" ? "Carters' yard" : find(k)->name; }
using Hands = std::vector<std::pair<std::string, double>>;

/** What is made, and what the managers write down */
Numbers produce(State &s, const Hands &h, std::vector<std::string> &lacking) {
  Facts &f = s.facts;
  Planned &p = *s.planned;
  Numbers made;
  for (const std::string &k : makers()) {
    if (!exists(s, k)) continue;
    const StateFirm &firm = *find(k);
    const Industry *x0 = findIndustry(k);
    const bool dry = f.drought > 0;
    const double w = std::min(crew(h, k), places(s, k)), level = (k == "farm" ? 1 : reading(s)) * (k == "mill" ? loomLevel(s) : x0 && x0->skilled ? engineFit(s) : 1) * (x0 ? powered(s) : 1), norm = w * (k == "mill" && inland(s) ? SAWN : firm.rate) * level;
    double x = norm * effort(s, k) * fit(s, k);
    if (k == "farm") x = x * (dry ? 0.5 : 1) * (s.local ? s.local->fields : 1) + (f.reformed("plots") ? 95 * (dry ? 0.6 : 1) : 0);
    if (k == "kiln") x = std::min(x, f.linked() ? 60.0 : f.ferry2 ? 36.0 : 26.0);
    if (const std::string uses = x0 ? x0->uses : ""; !uses.empty() && w > 0) {
      const double part = std::ceil(w * x0->each);
      if (s.eco.goods.at(uses) < part + goodOf(uses).reserve) x /= 3, lacking.push_back(k);
      else use(s, uses, part, k);
    }
    Report *last = p.report(k);
    const double got = x + (last ? last->rest : 0), all = std::floor(got);
    made[k] = all;
    const bool saws = k == "mill" && inland(s); // timber goes on the pile, and there is no cloth to steal
    if (saws) stack(s, all), made[k] = 0;
    else make(s, firm.good, all, k);
    const auto b = p.bosses.find(k);
    const double lie = f.reformed("press") ? 0.05 : clamp((1 - (b != p.bosses.end() ? b->second.honest : 0.6)) * (f.reformed("councils") ? 0.5 : 1), 0, 1);
    const double goal = norm * f.target.at(k) / 100, said = std::max(all, all + (goal - all) * lie);
    if (!last) p.last.emplace_back(k, Report{}), last = &p.last.back().second;
    *last = {got - all, all, jsRound(said), jsRound(goal)};
    if (const auto book = p.book.find(firm.good); !saws && book != p.book.end()) book->second = clamp(book->second + (said - all), 0, 4000);
  }
  return made;
}
/** Machines wear out, faster under high targets. Nobody reports it, because repairs stop the work and the plan does not wait. */
void wearOut(State &s, const Hands &h) {
  Facts &f = s.facts;
  for (auto j = f.jam.begin(); j != f.jam.end();) j = --j->second <= 0 ? f.jam.erase(j) : std::next(j);
  double push = 0, people = 0;
  for (const std::string &k : makers()) {
    if (!exists(s, k)) continue;
    const double t = f.target.at(k) / 100, w = f.wear[k] = clamp(wear(s, k) - 0.34 * t * t * (1 + hangover(s, k)), 0, 100); // unsteady hands break machines
    if (!jammed(s, k) && w < 45 && next(s.rng) < (45 - w) / 45 * 0.06) {
      f.jam[k] = 5;
      say(s, called(s, k) + ": a worn-out machine has broken, and most of the work stops for five weeks. The manager says nobody warned him.", "bad");
    }
    push += (f.target.at(k) - 100) * crew(h, k);
    people += crew(h, k);
  }
  f.tired = clamp(f.tired + push / std::max(1.0, people) / 100 * 0.03 - 0.005, 0, 1);
}
/** Goods that never reach the shops. The emptier the shelves and the fuller the pockets, the better the hidden trade pays. */
Numbers hiddenTrade(State &s, double n, const Numbers &made, double loose) {
  Facts &f = s.facts;
  Planned &p = *s.planned;
  const double pull = clamp((f.queueFood + f.queueCloth) * 0.5 + loose * 0.25 + idleCash(s) * 0.3 + f.rule("perks") / 500 + moonshine(s), 0, 1) * (f.reformed("shops") ? 0.3 : 1) * (f.reformed("press") ? 0.7 : 1) * (f.raid > 0 ? 0.35 : 1);
  p.black += (pull - p.black) * 0.08;
  Numbers gone;
  for (const auto &[g, price] : {std::pair{std::string("food"), 20.0}, {std::string("cloth"), 24.0}}) {
    const auto m = made.find(g == "food" ? "farm" : "mill");
    const double lost = use(s, g, std::floor((m == made.end() ? 0 : m->second) * (0.02 + p.black * 0.12)), g == "food" ? "farm" : "mill");
    gone[g] = lost;
    if (lost == 0) continue;
    p.book[g] = clamp(p.book[g] + lost * (f.reformed("press") ? 0.1 : 0.7), 0, 4000);
    for (const auto &b : s.groups) {
      if (b.id == "yara" || b.id == "ines") continue;
      const double x = std::min(s.eco.money.at(b.id) * 0.05, lost * price * b.n / n);
      pay(s, b.id, "ines", x * 0.4, nullptr, By::Savings);
      pay(s, b.id, "yara", x * 0.6, nullptr, By::Savings);
    }
  }
  return gone;
}
/** The shops sell at your prices. If there is not enough, people queue, and their money stays in the drawer. */
double shops(State &s, double n, const Hands &h, const Numbers &gone, double loose) {
  Facts &f = s.facts;
  Planned &p = *s.planned;
  const double cloth = f.rule("clothPrice"), food = f.rule("foodPrice");
  double mouths = 0, ships = 0, sent = 0;
  for (const auto &g : s.groups) mouths += eats(g);
  const double wantCloth = jsRound(n * clamp(1.46 - cloth * 0.05, 0.4, 1.3) * (1 + loose * 0.5)), wantFood = jsRound(mouths * (1.06 - food * 0.008) * (1 + loose * 0.12)),
               staff = clamp(crew(h, "shop") / std::ceil(population(s) / 18.0) * (f.reformed("shops") ? 1.3 : 1), 0.4, 1);
  if (s.stores) {
    customers(s, "food", wantFood, [](const Who &w) { return w.eats; });
    customers(s, "cloth", wantCloth, [](const Who &w) { return w.n; });
    haul(s);
  }
  double &store = s.eco.goods.at("cloth");
  if (s.eco.sell["cloth"]) { // what you promise abroad leaves before the shops open
    const double had = store;
    ships = exportSale(s, "cloth", std::min(40.0, store));
    sent = had - store;
  }
  for (const std::string g : {"food", "cloth"}) {
    const bool eat = g == "food";
    const double want = eat ? wantFood : wantCloth, price = eat ? food : cloth, got = s.stores ? counter(s, g, staff) : use(s, g, std::min(std::ceil(want * staff), s.eco.goods.at(g))), left = s.eco.goods.at(g);
    collect(s, "state", [&](const Who &w) { return eat && w.h && w.h->care ? 0 : (s.stores ? want * filled(s, *w.h, g) : got) * price * (eat ? w.eats / mouths : w.n / n); }, eat ? "Food sold" : "Cloth sold");
    double &queue = eat ? f.queueFood : f.queueCloth;
    queue += (clamp(1 - got / want, 0, 1) * (f.reformed("shops") ? 0.7 : 1) - queue) * 0.16;
    Json &shelf = s.rest["shelf"], row = Json::object();
    row["want"] = want;
    row["got"] = got;
    row["gone"] = gone.at(g);
    row["sent"] = eat ? 0 : sent;
    row["left"] = left;
    row["staff"] = staff;
    shelf[g] = std::move(row);
    if (s.week % 4 == 0) {
      const Json *was = shelf.find(g + "Was");
      shelf[g + "Was"] = Json::list(std::vector<double>{was ? was->items.at(1).number() : queue, queue});
    }
    if (left < 20 && p.book.at(g) > 250) {
      tell(s, "empty" + g, "The books say there are " + thousands(jsRound(p.book.at(g))) + " " + g + " in store. The shelves are empty. Somebody has been writing down what you wanted to read.", "bad", "ines", 70);
      p.book.at(g) = 0;
      p.seen[g] = s.week;
    }
  }
  return ships;
}
/** Coffee, soap and shoes from abroad, and what your own factories make for the shops at home */
void comforts(State &s, double n) {
  Facts &f = s.facts;
  Economy &e = s.eco;
  const double treats = f.rule("treats"), fx = *e.fx;
  const bool can = f.quarantine == 0 && !f.broke;
  f.ship += ((treats != 0 ? (can ? clamp((fx - promisedFx(s)) / (n * treats / 100 * 7), 0, 1) : 0) : 1) - f.ship) * 0.2;
  if (treats != 0 && can && fx > 3000) {
    const double x = std::min(fx - 3000, n * treats / 100 * 7);
    pay(s, "state", "abroad", x, "Goods from abroad");
    collect(s, "state", [&](const Who &w) { return std::min(std::max(0.0, w.money - w.n * 120) * 0.08, x * 1.6 * w.n / n); }, "Goods from abroad sold");
  }
  double all = 0;
  const double home = f.rule("home");
  if (home != 0)
    for (const auto &firm : s.firms) {
      const Report *last = s.planned->report(firm.k);
      if (!last) continue;
      const std::string g = findIndustry(firm.k)->good;
      const double price = jsRound(basePrice(g) * 1.5);
      double purse = 0;
      for (const auto &w : everybody(s)) purse += std::max(0.0, w.money - w.n * 200);
      const double sold = use(s, g, std::min({spare(s, g), std::ceil(last->made * home / 100), std::floor(purse * 0.04 / price)}), firm.k);
      if (sold != 0) collect(s, "state", [&](const Who &w) { return sold * price * std::max(0.0, w.money - w.n * 200) / purse; }, "Factory goods sold at home");
      all += sold * price;
      if (g == "appliances") f.sold = sold;
    }
  s.rest["homeSold"] = all;
}
/** Factories for export */
double factories(State &s, const Hands &h) {
  double ships = 0;
  for (auto &f : s.firms) {
    const Industry &x = *findIndustry(f.k);
    Lot &l = *s.lot(f.lot);
    f.hands = f.want = l.on ? static_cast<int>(std::min<double>(crew(h, f.k), x.jobs * f.size)) : 0;
    if (f.grow && --f.grow == 0) {
      f.size++;
      l.up = f.size - 1;
      say(s, "The " + lower(x.name) + " has opened another hall.", "good");
    }
    if (l.on && f.born && s.week - *f.born == 96) say(s, "Others have copied what the " + lower(x.name) + " makes, and its price is slipping. New machines would put it ahead again.", "bad");
    if (l.on && s.eco.sell[x.good]) ships += exportSale(s, x.good, std::min(spare(s, x.good), std::floor(x.jobs * f.size * x.rate * 1.5)));
    if (s.eco.goods.at(x.good) > 500) exportSale(s, x.good, s.eco.goods.at(x.good) - 500);
  }
  return ships;
}
/** Everybody is paid by the state, whether there is anything to do or not. An empty treasury pays the share it can afford. */
void household(State &s, double n, const Hands &h, double part) {
  Facts &f = s.facts;
  Economy &e = s.eco;
  const double rent = f.rule("rentPrice");
  const double meals = std::min(crew(h, "service"), places(s, "service")) * 30;
  collect(s, "state", [&](const Who &w) { return std::min(std::max(0.0, w.money - w.n * 90) * 0.08, meals * w.n / n); }, "Canteens and laundries");
  for (const auto &g : s.groups) pay(s, "state", g.id, g.n * f.pay.at(g.id) * part, g.id == "tomas" ? "Pensions" : "Wages");
  if (s.houses) { // without a home there is no rent to pay
    collect(s, "state", [&](const Who &w) { return !w.h->care && (w.h->home >= 0 || !w.h->camp.empty()) ? rent : 0; }, "Rent");
    collect(s, "state", [](const Who &) { return 4.4; }, "Fees and services");
  } else for (const auto &g : s.groups) {
    take(s, g, g.n * rent, "Rent");
    take(s, g, g.n * 4.4, "Fees and services");
  }
  double workers = 0;
  for (const std::string &k : makers()) if (k != "farm" && exists(s, k)) workers += crew(h, k);
  const double bill = n * 0.8 + f.rule("perks") * 9 + workers * 2.2, x = std::min(bill, std::max(bill * 0.4, *e.fx));
  pay(s, "state", "abroad", x, "Coal, medicine and other imports");
  f.cold += (1 - x / bill - f.cold) * 0.15;
  if (f.cold > 0.2) tell(s, "cold", "The coal ship did not unload. Without foreign money the stoves stay cold and the clinic runs out of medicine.", "bad", "nandi", 60);
  for (const char *id : {"yara", "ines"}) pay(s, id, "abroad", std::max(0.0, e.money.at(id) - s.group(id).n * 260) * 0.12, nullptr, By::Savings); // hidden money goes into things from abroad
  for (auto &r : f.rent) r.second = rent;
}
/** Upkeep, clinics, schools, sites and loans. Firms keep no money of their own. */
void townWorks(State &s, const Hands &h, double part) {
  Facts &f = s.facts;
  Economy &e = s.eco;
  const double keep = f.rule("upkeep") / 100 * (f.broke ? part * 0.6 : 1), staff = std::max(0, count(s, "clinic") - 1) * 180 * part;
  pay(s, "state", "abroad", (130 + count(s, "flats") * 95 + (f.open ? 60 : 0) + (f.tram ? 80 : 0) + 30 * lines(s)) * keep, "Upkeep");
  const Bills b = bills(s);
  pay(s, "state", "nandi", staff * 0.7, "Clinics");
  pay(s, "state", "abroad", staff * 0.3, "Clinics");
  pay(s, "state", "rosa", b.primary * part * 0.8, "Primary schools");
  pay(s, "state", "abroad", b.primary * part * 0.2, "Primary schools");
  pay(s, "state", "rosa", b.trades * part, "Vocational school");
  pay(s, "state", "abroad", std::min(b.university, std::max(0.0, *e.fx)), "University places abroad");
  centres(s, part);
  careWeek(s, part);
  if (const double x = patrolCost(s); x > 0) pay(s, "state", "karel", x, "Patrols");
  const auto boss = s.planned->bosses.find("build");
  const double real = keep * (f.reformed("press") ? 1 : 0.86 + 0.14 * (boss != s.planned->bosses.end() ? boss->second.honest : 1));
  f.roads = clamp(f.roads - 0.42 - carWear(s) + 0.46 * real, 0, 100);
  accidents(s, real);
  e.buildPace = clamp(crew(h, "build") / 38, 0.1, 1.7) * effort(s, "build") * 1.15;
  works(s);
  if (e.money.at("state") < 0 && (!s.local || s.local->seat)) pay(s, "state", "abroad", -e.money.at("state") * 0.2 / YEAR, "Interest");
  loans(s);
  for (const char *k : {"mill", "kiln", "farm", "shop", "port"}) if (e.money.at(k) != 0) pay(s, k, "state", e.money.at(k), "Exports");
  for (const auto &x : INDUSTRIES) if (e.money.at(x.id) != 0) pay(s, x.id, "state", e.money.at(x.id), "Exports");
  if (e.money.at("build") != 0) pay(s, "build", "abroad", e.money.at("build"));
}
/** The party watches two things: whether the plan is met on paper, and whether its own people live well */
void partyMood(State &s) {
  Planned &p = *s.planned;
  double met = 0, targets = 0;
  for (const auto &l : p.last) met += l.second.goal != 0 ? std::min(1.1, l.second.said / l.second.goal) : 1;
  met /= std::max<size_t>(1, p.last.size());
  for (const auto &k : makers()) targets += s.facts.target.at(k);
  const double goal = clamp(12 + met * 30 + s.facts.rule("perks") * 0.22 + (allotment(s) == ByFavour ? 3 : allotment(s) == ByWait ? -3 : 0) + (approval(s) - 40) * 0.5 + (s.eco.money.at("state") > 0 ? 5 : -10) - static_cast<double>(s.facts.reforms.size()) * 3 + (targets / static_cast<double>(makers().size()) - 100) * 0.15 - std::min(12.0, p.printed / 8000), 0, 100);
  s.party += (goal - s.party) * 0.02;
  if (p.printed > 0) p.printed = std::max(0.0, p.printed - 120);
  if (s.facts.closed && s.week % 4 == 0) like(s, {}, -0.35);
}
void drain(State &s) {
  if (s.week % 12 || s.facts.closed || s.facts.rule("spread") >= 15 || s.facts.rivalLife <= 46 || s.group("davi").n <= 12) return;
  Group &g = s.group(s.week % 24 ? "davi" : "nandi");
  if (g.n <= 12) return;
  leave(s, g);
  tell(s, "drain", "Skilled people are leaving. Elsewhere, their work earns twice as much.", "bad", g.id, 72);
}

No setting(State &s, const Json &a) {
  struct Limit { const char *k; double from, to; };
  static const Limit LIMITS[] = {{"wage", 20, 50}, {"spread", 0, 60}, {"foodPrice", 3, 16}, {"clothPrice", 3, 20}, {"rentPrice", 1, 10}, {"grain", 0, 300}, {"perks", 0, 100}, {"treats", 0, 100}, {"wares", 0, 100}, {"home", 0, 100}, {"upkeep", 0, 130}, {"pension", 50, 150}, {"primary", 0, 150}, {"trades", 0, 150}, {"university", 0, 150}, {"coal", 0, 12}, {"first", 0, 2}, {"spirits", 2, 20}, {"patrol", 0, 100}, {"oldplaces", 0, 60}, {"oldshare", 0, 90}, {"allot", 0, 2}};
  const std::string k = a.word("k");
  const auto x = a.whole("v");
  const auto l = std::find_if(std::begin(LIMITS), std::end(LIMITS), [&](const Limit &y) { return k == y.k; });
  if (l == std::end(LIMITS) || !x) return "Unknown setting.";
  const double v = clamp(*x, l->from, l->to), was = s.facts.rule(k.c_str());
  if (k == "wage" && v < was) like(s, {}, -(was - v) * 0.8);
  if (k == "perks") party(s, (v - was) * 0.06);
  s.facts.policy[k] = v;
  setWages(s);
  return {};
}
No target(State &s, const Json &a) {
  const auto v = a.whole("v");
  if (!targeted(a.word("k")) || !v) return "Unknown firm.";
  s.facts.target[a.word("k")] = clamp(*v, 70, s.facts.reformed("councils") ? 110 : 140);
  return {};
}
No move(State &s, const Json &a) {
  const std::string from = a.word("from"), to = a.word("to");
  const auto n = a.whole("n");
  if (!find(from) || !find(to) || from == to || !exists(s, to) || !n || *n < 1) return "Unknown order.";
  const Hands h = hands(s);
  const double most = places(s, to), there = crew(h, to);
  if (there + *n > most) return called(s, to) + ": there is work for " + whole(most) + " households at most, and " + whole(there) + " are there. More people would only stand around.";
  if (crew(h, from) - *n < 4) return "A few people have to stay, or the place falls apart.";
  for (auto &x : s.facts.shift) if (x.first == from) x.second -= *n; else if (x.first == to) x.second += *n;
  for (auto &g : s.groups) if (from == profile(g.id).work) sway(s, g, -*n * 0.12);
  return {};
}
No boss(State &s, const std::string &k) {
  Planned &p = *s.planned;
  const auto b = p.bosses.find(k);
  if (b == p.bosses.end()) return "Unknown firm.";
  if (s.week - b->second.since < 12 && b->second.since) return "The new manager has only just started.";
  const std::string old = b->second.name;
  b->second = newBoss(s);
  party(s, -2.5);
  say(s, called(s, k) + ": " + old + " is out, " + b->second.name + " takes over. It needs a few weeks to settle.");
  return {};
}
No repair(State &s, const std::string &k, bool patch) {
  Facts &f = s.facts;
  double &cash = s.eco.money.at("state");
  const auto w = f.wear.find(k);
  if (w == f.wear.end() || !exists(s, k)) return "Unknown firm.";
  const std::string name = called(s, k);
  if (patch) {
    if (w->second >= 60) return "It still runs well enough without this.";
    if (cash < PATCH) return "The town does not have that much money.";
    pay(s, "state", "karel", PATCH, "Repairs");
    w->second = std::min(62.0, w->second + 24);
    f.jam[k] = 2;
    say(s, name + ": the mechanics take old machines apart to keep the others running.");
    return {};
  }
  if (w->second > 80) return "These machines are still good.";
  if (s.eco.goods.at("machines") < REPAIR_MACHINES) return "This needs 2 machines in your yard. They come from abroad.";
  if (cash < REPAIR_COST) return "The town does not have that much money.";
  use(s, "machines", REPAIR_MACHINES);
  pay(s, "state", "abroad", REPAIR_COST, "Repairs");
  w->second = 100;
  f.jam[k] = 2;
  say(s, name + ": new machines are going in. Most of the work stops for two weeks.", "good");
  return {};
}
No inspect(State &s, const std::string &k) {
  Planned &p = *s.planned;
  const auto b = p.bosses.find(k);
  const Report *l = p.report(k);
  if (b == p.bosses.end() || !l) return "Unknown firm.";
  if (s.eco.money.at("state") < 600) return "The town does not have that much money.";
  pay(s, "state", "abroad", 600, "Inspections");
  p.seen[k] = s.week;
  if (const auto book = p.book.find(find(k)->good); book != p.book.end()) book->second = 0;
  const bool lies = l->said - l->made > l->goal * 0.05;
  const std::string head = "Your inspectors counted. The " + lower(called(s, k));
  say(s, lies ? head + " made " + whole(l->made) + ", not " + whole(l->said) + "." : head + " reports the truth.", lies ? "bad" : "good");
  b->second.honest = std::min(0.92, b->second.honest + 0.06);
  return {};
}
No reform(State &s, const std::string &k) {
  Facts &f = s.facts;
  const auto r = std::find_if(std::begin(REFORMS), std::end(REFORMS), [&](const Reform &x) { return k == x.id; });
  if (r == std::end(REFORMS)) return "Unknown reform.";
  if (f.reformed(r->id)) return "You have already done this.";
  if (const int wait = 40 - s.week + s.planned->reformAt; wait > 0) return "The party will not hear of another reform yet. Wait " + std::to_string((wait + 3) / 4) + " more months.";
  f.reforms[k] = s.week;
  s.planned->reformAt = s.week;
  party(s, -r->party);
  like(s, {}, 3);
  if (k == "plots") like(s, {"baraka"}, 10);
  if (k == "councils") for (auto &t : f.target) t.second = std::min(110.0, t.second);
  say(s, std::string("Reform: ") + r->name + ". People are talking about it in every kitchen.", "good");
  return {};
}
No print(State &s, std::optional<double> n) {
  if (!n || (*n != 5000 && *n != 10000 && *n != 20000)) return "Unknown sum.";
  pay(s, "bank", "state", *n, "Printed money");
  const double all = population(s);
  for (const auto &g : s.groups) pay(s, "state", g.id, *n * 0.35 * g.n / all, "Bonuses");
  s.planned->printed += *n;
  return {};
}
No border(State &s) {
  const bool shut = s.facts.closed = !s.facts.closed;
  like(s, {}, shut ? -7 : 6);
  party(s, shut ? 5 : -5);
  say(s, shut ? "The border is closed. Nobody leaves without a permit." : "The border is open again.", shut ? "bad" : "good");
  return {};
}
No found(State &s, const std::string &k) {
  const Industry *x = findIndustry(k);
  if (!x) return "Unknown factory.";
  if (inland(s) && k == "cannery") return "There is no sea here, and no fish.";
  Economy &e = s.eco;
  Firm *own = nullptr;
  for (auto &f : s.firms) if (f.k == k) { own = &f; break; }
  const auto lot = plot(s, k);
  const double free = trained(s) - wanted(s);
  if (!lot) return own ? "It cannot grow any further now." : "Both factory sites are taken.";
  if (x->skilled && free < FITTERS) return "This needs 10 trained people who are not needed elsewhere. Train about " + whole(std::ceil(FITTERS - trained(s) + wanted(s))) + " more first.";
  if (e.goods.at("machines") < 2 || e.goods.at("bricks") < 30) return "This needs 2 machines and 30 bricks in the yard.";
  if (e.money.at("state") < 12000) return "The town does not have 12,000 for this.";
  if (*e.fx < 6000) return "Half of this has to be paid in foreign money, and you have less than 6,000.";
  use(s, "machines", 2, *lot);
  use(s, "bricks", 30, *lot);
  pay(s, "state", "abroad", 12000, "State factories");
  if (own) own->grow = 16;
  else {
    Firm f;
    f.k = k;
    f.lot = *lot;
    f.stake = true;
    f.born = s.week + 20;
    f.raw = Json::object();
    f.raw["k"] = k;
    f.raw["lot"] = *lot;
    s.firms.push_back(std::move(f));
    s.lot(*lot)->rise = 20;
    s.planned->bosses[k] = newBoss(s);
    s.facts.wear[k] = 100;
  }
  say(s, std::string("Order given: ") + (own ? "another hall for the " : "a state ") + lower(x->name) + ". Move people there once it is finished.", "good");
  return {};
}
} // namespace

bool exists(const State &s, const std::string &k) {
  if (!findIndustry(k)) return true;
  for (const auto &f : s.firms) if (f.k == k) return s.lot(f.lot)->on;
  return false;
}
double crew(const Hands &h, const std::string &k) { for (const auto &x : h) if (x.first == k) return x.second; return 0; }
double effort(State &s, const std::string &k) {
  const Facts &f = s.facts;
  const Planned &p = *s.planned;
  const auto target = f.target.find(k);
  const auto b = p.bosses.find(k);
  const double q = (f.queueFood + f.queueCloth) / 2, t = target != f.target.end() && target->second != 0 ? target->second / 100 : 1;
  const double lead = b == p.bosses.end() ? 1 : s.week - b->second.since < 6 && b->second.since > 0 ? 0.88 : b->second.skill;
  return clamp((0.93 + (approval(s) - 45) * 0.0015 + (f.rule("wage") - 30) * 0.008 + (f.reformed("councils") ? 0.08 : 0) - q * 0.12 - f.tired * (s.houses ? TIRED : 0.35) - p.stale - idleCash(s) * (s.houses ? USELESS : 0.22) - hangover(s, k) + (t - 1) * 0.55) * lead, 0.35, 1.5);
}
double fit(const State &s, const std::string &k) { return jammed(s, k) ? 0.25 : clamp(0.45 + wear(s, k) / 100 * 0.65, 0.45, 1); }
double shopsLack(const State &s) {
  auto shift = s.facts.shift; // counting may tidy up the shifts, and that must not change the game
  const double need = std::ceil(std::ceil(population(s) / 18.0) / (s.facts.reformed("shops") ? 1.3 : 1));
  return std::max(0.0, need - crew(hands(s, shift), "shop"));
}
double places(const State &s, const std::string &k) {
  const StateFirm &f = *find(k);
  if (k == "shop" || k == "service") return jsRound(f.room * std::max(1.0, static_cast<double>(population(s)) / s.folk.start));
  if (f.room != 0) return f.room;
  for (const auto &x : s.firms) if (x.k == k) return findIndustry(k)->jobs * std::max(1, x.size);
  return findIndustry(k)->jobs;
}
Boss newBoss(State &s) {
  Boss b;
  b.name = NAMES[floorInt(next(s.rng) * std::size(NAMES))];
  b.skill = 0.82 + next(s.rng) * 0.36 + ideas(s);
  b.honest = 0.25 + next(s.rng) * 0.65;
  b.since = s.week;
  return b;
}
std::string liar(const State &s) {
  std::string worst;
  double most = 0;
  for (const std::string &k : makers()) {
    const Report *l = const_cast<Planned &>(*s.planned).report(k);
    if (!l || !(l->said - l->made > l->goal * 0.12) || !s.planned->bosses.count(k)) continue;
    if (const double x = l->said / l->goal; worst.empty() || x > most) worst = k, most = x;
  }
  return worst;
}
void party(State &s, double v) { s.party = clamp(s.party + v, 0, 100); }
void setWages(State &s) {
  Facts &f = s.facts;
  const double wage = f.rule("wage");
  for (const auto &g : s.groups) f.pay[g.id] = g.id == "tomas" ? 20 * f.rule("pension") / 100 : g.id == "yara" ? wage * (1.2 + f.rule("perks") / 100) : wage * (1 + (profile(g.id).skilled ? f.rule("spread") / 100 : 0));
}

std::optional<No> actPlan(State &s, const Json &a) {
  const std::string t = a.word("t"), k = a.word("k");
  if (t == "borrow" && a.word("who") != "bank") return No("No lender like this deals with a planned town.");
  if (t == "invite") return No("Private firms cannot settle here. You can found a state factory yourself.");
  if (t == "settle") return No("Nobody is on strike.");
  if (t == "policy") return setting(s, a);
  if (t == "target") return target(s, a);
  if (t == "move") return move(s, a);
  if (t == "boss") return boss(s, k);
  if (t == "repair") return repair(s, k, a.truth("patch"));
  if (t == "inspect") return inspect(s, k);
  if (t == "reform") return reform(s, k);
  if (t == "print") return print(s, a.whole("n"));
  if (t == "border") return border(s);
  if (t == "found") return found(s, k);
  return {};
}

void stepPlan(State &s) {
  s.week++;
  Facts &f = s.facts;
  Economy &e = s.eco;
  Planned &p = *s.planned;
  const double n = population(s); // everything this week counts the town as it was before the events
  setWages(s);
  double ships = 0;
  events(s);
  market(s);
  worldPrices(s);
  if (s.week % 4 == 0 && f.quarantine == 0) ships += commcap::ships(s);
  countDown(s);
  const Hands h = hands(s);
  const double part = f.part += (clamp(1 + (e.money.at("state") + 5500) / 12000, 0.5, 1) - f.part) * 0.3;
  f.broke = part < 0.97;
  s.mill.jobs = std::min(82.0, crew(h, "mill"));
  const double top = 1 + (count(s, "vocational") ? 0.12 * skillFit(s) : 0) + ideas(s);
  s.mill.skill = clamp(s.mill.skill + clamp(top - s.mill.skill, -0.002, 0.0012 * training(s)), 0.7, 1.22);
  std::vector<std::string> lacking;
  const Numbers made = produce(s, h, lacking);
  const double bricks = std::max(0.0, e.goods.at("bricks") - 170);
  p.bricksOut += (bricks - p.bricksOut) * 0.1;
  if (bricks != 0) {
    use(s, "bricks", bricks, "harbour");
    pay(s, "abroad", "state", bricks * jsRound(80 * clamp(1.3 - p.bricksOut * 0.013, 0.3, 1)), "Bricks sold abroad"); // many bricks at once lower their price
    ships += bricks;
  }
  wearOut(s, h);
  // Without rivals or reward, work slowly settles into routine. Better pay for skill and a say for workers slow it.
  p.stale = clamp(p.stale + 0.0009 - std::min(f.rule("spread"), 40.0) * 0.00002 - (f.reformed("councils") ? 0.0005 : 0), 0, 0.3);
  if (s.week % 96 == 0 && p.stale > 0.05) say(s, "Davi Santor: \"Whether I do it well or badly, I am paid the same. So people stop asking.\"", "bad", "davi");
  // Grain from abroad, on your order
  const double order = f.rule("grain"), grain = f.quarantine != 0 || (s.local && !s.local->sea) ? 0 : std::min(f.broke ? std::min(order, 120.0) : order, std::max(0.0, std::floor((*e.fx - (f.queueFood > 0.1 ? 0 : 2000)) / 10)));
  p.landed = grain;
  if (grain < order && f.quarantine == 0 && !(s.local && !s.local->sea)) tell(s, "nograin", "The grain ships want foreign money, and we have none left.", "bad", {}, 40);
  if (grain != 0) {
    make(s, "food", grain);
    pay(s, "state", "abroad", grain * 10, "Grain from abroad");
    ships += grain;
  }
  loadGoods(s);
  if (e.goods.at("food") > 2200) use(s, "food", e.goods.at("food") - 2200);
  localWeek(s);
  const double loose = clamp((groupsMoney(s) / n - 140) / 500, 0, 1);
  const Numbers gone = hiddenTrade(s, n, made, loose);
  ships += shops(s, n, h, gone, loose);
  comforts(s, n);
  ships += wantsWeek(s);
  ships += factories(s, h);
  settle(s);
  finishCottages(s);
  pay(s, "abroad", "state", f.quarantine != 0 ? 500 : clamp(crew(h, "port") / 44, 0.3, 1.15) * 1400 + (ships + freight(s)) * 6 + static_cast<double>(e.deals.size()) * 220, "Harbour");
  household(s, n, h, part);
  townWorks(s, h, part);
  partyMood(s);
  standStill(s, h, lacking, !s.projects.empty() && std::all_of(s.projects.begin(), s.projects.end(), [](const Project &x) { return x.wait.has_value(); }));
  drinks(s);
  peopleWeek(s);
  drain(s);
  if (f.queueFood > 0.2) tell(s, "queuefood", "The queue for bread starts at four in the morning.", "bad", "tomas", 60);
  if (f.queueCloth > 0.2) tell(s, "queuecloth", "There is a queue at the cloth shop. Nobody knows what is being sold, but everybody has joined it.", "bad", "rosa", 60);
  if (p.black > 0.35) tell(s, "black", "On the quay you can buy anything, at three times the price.", "bad", "jonah", 70);
  if (f.tired > 0.4) tell(s, "tired", "Amara Tobin: \"We run the looms until somebody faints. Then we run them faster.\"", "bad", "amara", 60);
  if (f.broke) tell(s, "broke", "The treasury is empty. Wages are paid at " + whole(jsRound(part * 100)) + "%.", "bad", {}, 24);
  // If the streets have had enough, no congress can save you
  double &crowds = *s.over2;
  crowds = (s.local && s.local->nation >= 0 ? s.local->nation : approval(s)) < 23 ? crowds + 1 : std::max(0.0, crowds - 1);
  if (crowds == 4) say(s, "Crowds stand in front of the town hall every evening. If life does not improve soon, they will not go home.", "bad");
  finishWeek(s);
  if (s.over.isNull() && crowds > 26 && s.foe.power) {
    say(s, "The square is full. " + opponent(s) + " has resigned, and you are called back.", "good");
    change(s, false);
  }
  if (s.over.isNull() && crowds > 26) {
    s.over = Json::object();
    s.over["votes"] = backing(s);
    s.over["won"] = false;
    s.over["rising"] = true;
    Json entry = s.over;
    entry["term"] = s.term;
    s.rest["past"].items.push_back(std::move(entry));
  }
}
} // namespace commcap
