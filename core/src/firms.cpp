#include "firms.hpp"
#include "electric.hpp"
#include "learning.hpp"
#include "ledger.hpp"
#include "people.hpp"
#include "prices.hpp"
#include "works.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr int HALLS = 4;
constexpr double START = 55, BUILD = 61, WARN = 34, SHRINK = 24, LEAVE = 15; // steps on the scale from 0 to 100
const Industry &industryOf(const Firm &f) { return *findIndustry(f.k); }
std::string sentence(std::string t) { t[0] = static_cast<char>(t[0] - 'a' + 'A'); return t; }
std::string lower(std::string t) { t[0] = static_cast<char>(t[0] - 'A' + 'a'); return t; } // only the first word has a capital
struct Weighing {
  std::vector<Weight> list;
  void add(double x, const std::string &why) { if (const double r = jsRound(x); r != 0) list.push_back({r, why}); }
  std::vector<Weight> sorted() {
    std::stable_sort(list.begin(), list.end(), [](const Weight &a, const Weight &b) { return std::abs(a.points) > std::abs(b.points); });
    return std::move(list);
  }
};
/** The worst thing a firm sees here, as one sentence */
std::string because(const std::vector<Weight> &list, const char *other = "It sees no good future here") {
  std::string why = other;
  for (const auto &w : list) if (w.points < 0) { why = w.why; break; }
  return why.ends_with('.') ? why : why + ".";
}
double follow(double &mood, const std::vector<Weight> &list) {
  double t = 0;
  for (const auto &w : list) t += w.points;
  const double goal = clamp(50 + t, 0, 100);
  mood += (goal - mood) * 0.035;
  return goal;
}
/** The part of its jobs a firm dares to fill. A worried firm sends people home before it closes anything. */
double dares(const Firm &f) { return clamp(0.45 + f.mood.value_or(START) / 75, 0.45, 1); }
double full(const Industry &x, const Firm &f) { return x.jobs * f.size; }
double due(const State &s, const std::string &good, double part) {
  double t = 0;
  for (const auto &d : s.eco.deals) if (d.give == good) t += d.amount / part;
  return t;
}
double bustHit(const State &s) { const Bank &b = *s.eco.bank; return b.hit != 0 ? b.hit : 1; }

void confidence(State &s, Firm &f) {
  const Industry &x = industryOf(f);
  const std::string n = lower(x.name);
  const auto list = weighs(s, f);
  f.goal = follow(*f.mood, list);
  f.glad = *f.mood > BUILD ? f.glad.value_or(0) + 1 : 0;
  if (*f.mood < WARN) tell(s, "worry" + f.k, "The " + n + " is worried and hires nobody. " + because(list) + " A trade deal for its " + goodName(x.good) + " would calm it.", "bad", {}, 60);
  if (*f.glad > 8 && !waits(s, f)) {
    pay(s, "abroad", f.k, 9000);
    pay(s, f.k, "build", 6000);
    s.eco.workLeft += 160;
    f.grow = 16;
    f.built = s.week;
    f.glad = 0;
    say(s, "The " + n + " trusts its future and builds another hall with its own money.", "good");
  }
  f.sour = *f.mood < (f.size > 1 ? SHRINK : LEAVE) && !f.grow ? f.sour.value_or(0) + 1 : 0;
  if (f.size > 1 && *f.sour >= 16) {
    f.size--;
    f.sour = 0;
    s.lot(f.lot)->up = f.size - 1;
    say(s, "The " + n + " closes one of its halls. " + because(list, "It has lost confidence"), "bad");
  } else if (f.size == 1 && *f.sour >= 20 && !f.leaves) {
    f.leaves = s.week + 28;
    f.sad = true;
    say(s, "The " + n + " has lost confidence and plans to close in seven months. " + because(list), "bad");
  }
  if (f.leaves && f.sad.value_or(false) && *f.mood > SHRINK) {
    f.leaves = 0;
    f.sad = false;
    say(s, "The " + n + " stays after all. It has found some hope again.", "good");
  }
}
/** How many people the firm wants this week */
void plans(State &s, Firm &f, const Industry &x) {
  const double d = priceNow(s, x.good), all = full(x, f), must = std::min(all, std::ceil(due(s, x.good, 4) / x.rate));
  if (f.born && s.week - *f.born == 96) say(s, "Others have copied what the " + lower(x.name) + " makes, and its price is slipping. New machines would put it ahead again.", "bad");
  if (d < 0.7) tell(s, "thin" + f.k, "The " + lower(x.name) + " has few orders and sends people home. A trade deal or a full warehouse would keep them at work.", "bad", {}, 60);
  double want = std::max(must, std::floor(all * (s.eco.sell[x.good] ? std::min(1.0, d * edge(s, x.good) * 1.05) : 1)));
  want = std::max(must, std::floor(want * dares(f)));
  if (s.eco.bank->bust) want = std::floor(want * (1 - 0.25 * bustHit(s)));
  f.want = static_cast<int>(want);
}
void close(State &s, Firm &f, const Industry &x) {
  Economy &e = s.eco;
  Lot &l = *s.lot(f.lot);
  l.on = 0;
  l.up.reset();
  pay(s, f.k, "abroad", e.money.at(f.k));
  f.gone = true;
  use(s, x.good, e.goods.at(x.good) - e.own.at(x.good), f.lot);
  e.burnt[f.k] = s.week + 96;
  for (auto &g : s.groups) g.firm = 0;
  say(s, "The " + lower(x.name) + " has closed its gates. " + std::to_string(f.hands) + " households lose their work.", "bad");
}
/** One week in one open firm. Returns the ships it brings. */
double workWeek(State &s, Firm &f) {
  Economy &e = s.eco;
  const Industry &x = industryOf(f);
  const std::string n = lower(x.name), good = x.good;
  double &cash = e.money.at(f.k);
  if (f.grow && --f.grow == 0) {
    f.size++;
    s.lot(f.lot)->up = f.size - 1;
    const char *const NTH[] = {"", "second", "third", "fourth"};
    say(s, "The " + n + " has opened its " + NTH[f.size - 1] + " hall.", "good");
  }
  plans(s, f, x);
  const std::string uses = x.uses;
  const double part = uses.empty() ? 0 : std::ceil(f.want * x.each), kept = uses.empty() ? 0 : goodOf(uses).reserve;
  if (part != 0 && e.goods.at(uses) < part + kept) { // building sites come first
    f.want = floorInt(f.want / 3.0);
    tell(s, "dry" + f.k, "The " + n + " gets too little " + goodName(uses) + " and stands almost still. The building sites are served first.", "bad", {}, 30);
  }
  std::vector<int> hired;
  for (auto &g : s.groups) {
    const int k = std::max(0, std::min(g.moved - *g.firm, f.want - f.hands));
    *g.firm += k;
    f.hands += k;
    hired.push_back(k);
  }
  // Output goes to partners first (see ships), the rest to the open market or into the warehouse
  const double got = f.hands * x.rate * reading(s) * (f.k == "engines" ? engineFit(s) : 1) * powered(s) + f.rest, made = std::floor(got), all = full(x, f);
  f.rest = got - made;
  if (made != 0) make(s, good, made, f.k);
  const bool poor = cash < f.hands * x.wage * 2;
  double out = e.sell[good] ? std::min(spare(s, good), all * x.rate * 1.5) : std::max(0.0, e.goods.at(good) - e.own.at(good) - all * x.rate * 16);
  if (!e.sell[good] && poor) {
    out = std::max(out, std::min(spare(s, good), all * x.rate * 2));
    if (out != 0) tell(s, "must" + f.k, "The " + n + " had to sell part of its stock to pay wages.", "note", {}, 30);
  }
  exportSale(s, good, std::floor(out));
  pay(s, f.k, "state", std::min(cash, jsRound(watts(s, f) * workShare(s) * WATT_PRICE)), "Electric power sold");
  if (part != 0 && f.hands) {
    const double u = use(s, uses, std::max(0.0, std::min(e.goods.at(uses) - kept, std::ceil(f.hands * x.each))), f.lot);
    const std::string sold = sentence(goodName(uses)) + " sold";
    pay(s, f.k, "state", std::min(cash, u * goodOf(uses).yard), sold.c_str());
  }
  // With households, the wage goes to those who really work here
  std::vector<double> crew(hired.begin(), hired.end());
  if (s.houses) {
    std::vector<double> here(s.groups.size(), 0);
    double all = 0;
    for (const auto &h : s.houses->list) if (h.job == Job::Factory && h.work == f.k) for (size_t i = 0; i < here.size(); i++) if (s.groups[i].id == h.group) here[i]++, all++;
    if (all > 0) for (size_t i = 0; i < here.size(); i++) crew[i] = f.hands * here[i] / all;
  }
  const double due = f.hands * x.wage, fair = s.houses && due > 0 ? std::min(1.0, std::max(0.0, cash) / due) : 1; // a short purse is shared fairly
  for (size_t i = 0; i < s.groups.size(); i++) if (crew[i] != 0) wages(s, f.k, s.groups[i], crew[i] * fair, x.wage, By::Factory);
  const double ships = jsRound(f.hands / 2.0);
  if (f.k == "engines" && s.week % 12 == 0 && f.hands > 8 && e.goods.at("machines") < 8 && e.money.at("state") > 2000) {
    make(s, "machines", 1, f.k);
    pay(s, "state", "engines", 450, "Machines from the engine works");
  }
  // Help from the town is there to pay wages. It is not paid out as profit in the week after.
  f.cushion = std::max(0.0, std::floor(f.cushion.value_or(0) * 0.985));
  if (cash > 6000 + *f.cushion) {
    const double profit = cash - (6000 + *f.cushion);
    pay(s, f.k, "state", profit * (f.stake ? 0.5 : s.week < f.free ? 0 : 0.25), f.stake ? "Your share of industry" : "Tax on profits");
    pay(s, f.k, "abroad", profit * (f.stake ? 0.4 : 0.7));
  }
  // A firm that came only for the gift leaves when the gift ends, unless the town itself has become a good place
  if (s.week == f.free && !f.stake) {
    if (const Place p = place(s, x); p.v < 0) {
      f.leaves = s.week + 28;
      say(s, "The tax break for the " + n + " is over, and it plans to leave in seven months. " + p.why, "bad");
    }
  }
  f.low = cash < 200 && f.hands ? f.low + 1 : 0;
  const bool sad = f.sad.value_or(false);
  if (e.ask.isNull() && (f.low == 5 || (f.leaves && f.leaves - s.week == 12 && (sad || place(s, x).v < 0)))) {
    e.asks["firm"] = f.k;
    e.ask = Json::object();
    e.ask["id"] = "closing";
    e.ask["w"] = s.week;
    e.lastAsk = s.week;
  }
  bool gone = f.leaves && s.week >= f.leaves;
  if (gone && !sad && place(s, x).v >= 0) {
    gone = false;
    f.leaves = 0;
    say(s, "The " + n + " stays. The town has become a good place to work.", "good");
  }
  if (gone || f.low > 16) close(s, f, x);
  return ships;
}
} // namespace

int jobless(const State &s) { int n = 0; for (const auto &g : s.groups) n += g.out; return n; }

Place place(const State &s, const Industry &x) {
  const Facts &f = s.facts;
  Place p{-18, {}, ""};
  const auto no = [&](double points, const std::string &why) { p.v -= points; p.bad.push_back({points, why}); };
  if (f.roads >= 75) p.v += 6;
  else if (f.roads < 60) no(10, "Our wagons would break on your roads.");
  if (f.tram) p.v += 8;
  const double grid = workShare(s);
  p.v += 4 * grid;
  if (grid < 1) no(12 * (1 - grid), "Your town has too little electric power for our machines.");
  const double free = trained(s) - wanted(s), lack = FITTERS - free;
  p.v += 8 * std::min(1.0, std::max(0.0, free) / 30) + 60 * ideas(s);
  if (x.skilled && lack > 0) no(20 + std::min(20.0, lack * 2), "We need trained fitters, and yours are all busy. Train about " + whole(std::ceil(lack)) + " more, then we talk.");
  const auto &deals = s.eco.deals;
  if (std::string(x.uses) == "timber" && s.eco.goods.at("timber") < 40 && !std::any_of(deals.begin(), deals.end(), [](const Deal &d) { return d.good == "timber"; })) no(24, "Furniture without a regular supply of timber? Sign a timber deal first.");
  if (f.rule("tariff") > 45) no(9, "With a tariff that high, other countries tax everything we would ship from here.");
  if (f.rule("tax") > 24) no(6, "Your taxes are high. Good people will not move here.");
  if (f.rule("duty") > 10) no((f.rule("duty") - 10) * 0.8, "Your export duty eats our profit.");
  if (f.strike) no(8, "Your workers are on strike. We will wait and see.");
  if (f.part < 0.8) no(30, "A town that cannot pay its nurses? Call us when you can.");
  const Weight *top = nullptr;
  for (const auto &w : p.bad) if (!top || w.points > top->points) top = &w;
  p.why = top ? top->why : "Your town is pleasant, but others offer us more. A tram or a vocational school would count for a lot.";
  return p;
}
std::vector<Weight> weighs(const State &s, const Firm &f) {
  const Industry &x = industryOf(f);
  const std::string n = goodName(x.good);
  const double d = priceNow(s, x.good), c = clamp(due(s, x.good, 1) / (full(x, f) * x.rate * 4), 0, 1);
  Weighing w;
  w.add(clamp((d - 1) * (1 - c) * 70, -34, 24), (d < 1 ? "The world pays little for " : "The world pays well for ") + n);
  if (c > 0) {
    w.add(14 * c, "Partners have ordered " + whole(jsRound(c * 100)) + "% of what it can make");
    if (d > 1.1) w.add(-(d - 1) * c * 45, "Its deals pay less than the market does now");
  }
  w.add((edge(s, x.good) - 1) * 45, "Others copy its product, and its machines are getting old");
  for (const auto &b : place(s, x).bad) w.add(-b.points * 0.45, b.why);
  if (s.facts.roads >= 75) w.add(3, "Good roads");
  if (s.facts.tram) w.add(4, "The tram brings its people to work");
  w.add(9 * workShare(s), "Electric power runs its machines");
  w.add(ideas(s) * 130, "Graduates improve its products");
  w.add((skillFit(s) - 1) * 14, "Too few people here have a trade");
  const double cash = s.eco.money.at(f.k), bill = std::max(1, f.hands) * x.wage;
  if (cash < bill * 4) w.add(-14 * (1 - cash / (bill * 4)), "It hardly has the money for wages");
  else if (cash > 5000) w.add(6, "It earns well");
  if (s.eco.bank->bust) w.add(-10 * bustHit(s), "The bank crisis");
  if (f.stake) w.add(4, "The town owns half of it and will not let it fall");
  return w.sorted();
}
double dealHelp(const State &s, const std::string &good, double amount) {
  for (const auto &f : s.firms) {
    if (good != industryOf(f).good) continue;
    if (!f.mood) return 0;
    const auto sum = [&](const State &at) { double t = 0; for (const auto &w : weighs(at, f)) t += w.points; return t; };
    State with = s;
    Deal d;
    d.give = good;
    d.amount = amount;
    with.eco.deals.push_back(std::move(d));
    return sum(with) - sum(s);
  }
  return 0;
}
std::vector<Weight> millWeighs(const State &s) {
  const double cash = s.eco.money.at("mill"), q = inland(s) ? s.mill.price / s.local->timber : s.mill.price / (6.3 * s.eco.world * (1 + s.facts.rule("tariff") / 100));
  const auto &deals = s.eco.deals;
  const double c = static_cast<double>(std::count_if(deals.begin(), deals.end(), [](const Deal &d) { return d.give == "cloth"; }));
  Weighing w;
  w.add(clamp((1.35 - q) * 45, -34, 24), inland(s) ? (q > 1.35 ? "Timber brings less than it costs to cut" : "Timber brings more than it costs to cut") : q > 1.35 ? "Foreign cloth is much cheaper" : "Its cloth can compete with the ships");
  w.add(c * 9, c > 1 ? "Partners have ordered cloth" : "A partner has ordered cloth");
  w.add((skillFit(s) - 1) * 14, inland(s) ? "Too few people here can look after the saws" : "Too few people here can look after the looms");
  if (s.mill.level) {
    const double grid = workShare(s);
    w.add(7 * grid, inland(s) ? "Electric power runs its saws" : "Electric power runs its looms");
    w.add(-6 * (1 - grid), inland(s) ? "Its saws get too little electric power" : "Its looms get too little electric power");
  }
  w.add(ideas(s) * 100, inland(s) ? "Graduates improve its machines" : "Graduates improve its patterns");
  if (cash < 2500) w.add(-12 * (1 - clamp(cash / 2500, 0, 1)), "It hardly has the money for wages");
  if (s.facts.rule("tax") > 24) w.add(-4, "High taxes");
  if (s.facts.strike && s.facts.strike->at == "mill") w.add(-10, "The strike");
  if (s.eco.aid != 0) w.add(8, "The town pays part of its costs");
  if (s.eco.bank->bust) w.add(-10 * bustHit(s), "The bank crisis");
  return w.sorted();
}
std::optional<std::string> waits(const State &s, const Firm &f) {
  if (f.size >= HALLS) return "Its ground is full.";
  if (f.grow) return "It is building.";
  if (*f.mood <= BUILD) return "It is not sure enough of its future.";
  if (f.hands < full(industryOf(f), f) * 0.85) return "It still has empty places in its halls.";
  if (jobless(s) < 6) return "It cannot find people. Nearly everybody has work.";
  if (s.week - *f.built < 48) return "It built only a short while ago.";
  return {};
}
std::optional<int> plot(const State &s, const std::string &id) {
  for (const auto &f : s.firms) if (f.k == id) return f.size < HALLS && !f.grow && s.lot(f.lot)->on ? std::optional<int>(f.lot) : std::nullopt;
  for (const std::string d : findIndustry(id)->at)
    for (const auto &l : s.lots)
      if (l.kind == "works" && l.d == d && std::none_of(s.firms.begin(), s.firms.end(), [&](const Firm &f) { return f.lot == l.id; })) return l.id;
  for (const auto &l : s.lots) // new land takes any industry
    if (l.kind == "works" && l.land && std::none_of(s.firms.begin(), s.firms.end(), [&](const Firm &f) { return f.lot == l.id; })) return l.id;
  return {};
}
Verdict courts(const State &s, const std::string &id, const std::string &pull) {
  const Industry *x = findIndustry(id);
  if (!x || (pull != "none" && pull != "grant" && pull != "free")) return {false, {}, "Unknown offer."};
  if (inland(s) && id == "cannery") return {false, {}, "There is no sea here, and no fish."};
  const Firm *own = nullptr;
  for (const auto &f : s.firms) if (f.k == id) { own = &f; break; }
  if (!plot(s, id)) return {false, {}, own ? "We are as large here as we want to be for now." : "You have no site left for us. All are taken."};
  if (pull == "grant" && s.eco.money.at("state") < 8000) return {false, {}, "You offer money that you do not have."};
  if (const auto b = s.eco.burnt.find(id); b != s.eco.burnt.end() && b->second > s.week) return {false, {}, "We left once. Give us time before you ask again."};
  const Place p = place(s, *x);
  double v = p.v + (pull == "grant" ? 13 : pull == "free" ? 17 : 0);
  std::string why = p.why;
  if (own) {
    v += 6;
    if (own->mood && *own->mood < 68) {
      v -= (68 - *own->mood) * 1.2;
      const auto list = weighs(s, *own);
      why = "We are not sure enough of our future here. " + because(list, "Orders could be better");
    }
  }
  if (own && own->hands < full(*x, *own) * 0.85) {
    v -= 60;
    why = "We still have empty places: " + std::to_string(own->hands) + " of " + std::to_string(x->jobs * own->size) + " are filled. Another hall would only stand there.";
  } else if (jobless(s) < 8) {
    v -= 24;
    why = "Everybody here has work already. Whom would we hire?";
  }
  return {v >= 0, v, v >= 0 ? "Agreed. We build with our own money, and we hire here." : why};
}
double canMake(const State &s, const std::string &good) {
  for (const auto &f : s.firms) {
    const Industry &x = industryOf(f);
    if (x.good != good) continue;
    return s.lot(f.lot)->on ? jsRound(x.jobs * f.size * x.rate * 4 * std::min(1.0, (f.hands + 6.0) / x.jobs)) : 0;
  }
  return 0;
}
double spare(const State &s, const std::string &g) {
  const auto own = s.eco.own.find(g);
  return std::max(0.0, s.eco.goods.at(g) - (own == s.eco.own.end() ? 0 : own->second) - (g == "cloth" ? 300 : due(s, g, 1)));
}

void millConfidence(State &s) {
  Mill &m = s.mill;
  const auto list = millWeighs(s);
  m.goal = follow(*m.mood, list);
  m.glad = *m.mood > BUILD ? m.glad.value_or(0) + 1 : 0;
  m.sour = *m.mood < SHRINK && m.jobs < m.cap - 12 ? m.sour.value_or(0) + 1 : 0;
  if (*m.glad >= 36 && m.jobs > m.cap * 0.95 && m.cap < 122 && jobless(s) > 5) {
    m.cap += 10;
    m.glad = 0;
    say(s, inland(s) ? "The sawmill trusts its future and makes room for ten more hands." : "The mill trusts its future and sets up looms for ten more weavers.", "good");
  }
  if (*m.sour >= 24 && m.cap > 36) {
    m.cap -= 10;
    m.sour = 0;
    say(s, std::string(inland(s) ? "The sawmill gives up ten of its places. " : "The mill sells ten of its looms. ") + because(list), "bad");
  }
  if (*m.mood < WARN) tell(s, "worrymill", "The owners of the mill are worried. " + because(list), "bad", "yara", 96);
}
bool wages(State &s, const std::string &from, const Group &g, double hands, double wage, By by, const char *why) {
  const double w = hands * wage, a = from == "state" ? w : std::min(w, std::max(0.0, s.eco.money.at(from))), t = jsRound(a * (s.facts.rule("tax") / 100));
  pay(s, from, g.id, a - t, why, by);
  if (from != "state") pay(s, from, "state", t, "Income tax");
  return a == w;
}
double industry(State &s) {
  double ships = 0;
  for (auto &g : s.groups) g.firm = 0;
  for (auto &f : s.firms) {
    const bool open = s.lot(f.lot)->on;
    if (open) confidence(s, f); // before the week's hiring, while last week's people are still counted
    f.want = f.hands = 0;
    if (open) ships += workWeek(s, f);
  }
  // Work draws people, once the town's own grown children have found some. They come from the countryside, and they need homes, doctors and schools too.
  int places = 0, hands = 0;
  for (const auto &f : s.firms) places += std::max(0, f.want - f.hands), hands += f.hands;
  const int often = places > 5 && jobless(s) < 12 && room(s) > 0.5 ? 3 : 12;
  if (s.week % often == 0 && hands > 7 && next(s.rng) >= s.young / 24.0) {
    const char *const WHO[] = {"palesa", "karel", "jonah", "davi"};
    Group &g = *std::find_if(s.groups.begin(), s.groups.end(), [&](const Group &x) { return x.id == WHO[(s.week / often) % 4]; });
    arrive(s, g, 1, false);
    g.out++;
    tell(s, "draw", "People from the villages arrive with a suitcase and ask where the new factory is.", "note", {}, 120);
  }
  s.firms.erase(std::remove_if(s.firms.begin(), s.firms.end(), [](const Firm &f) { return f.gone; }), s.firms.end());
  return ships;
}
} // namespace commcap
