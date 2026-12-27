#include "prices.hpp"
#include "ledger.hpp"
#include "wants.hpp"
#include <algorithm>

namespace commcap {
namespace {
/** What the town can sell abroad. base: the usual world price. norm: a normal week's output. */
struct Product { const char *good, *by; double base, norm; };
constexpr Product PRODUCTS[] = {{"cloth", "mill", 6.3, 40}, {"fish", "cannery", 62, 26}, {"furniture", "furniture", 148, 11}, {"engines", "engines", 368, 5}, {"appliances", "appliances", 96, 17}};
/** The open market. heat: how much each unit drives the price up. world: follows the world price of the day. */
struct Open { const char *good; double price, heat; bool world; };
constexpr Open OPEN[] = {{"timber", 126, 0.007, false}, {"machines", 980, 0.04, false}, {"bricks", 140, 0.005, false}, {"fish", 78, 0.004, true}, {"furniture", 185, 0.008, true}, {"engines", 460, 0.02, true}, {"appliances", 120, 0.006, true}, {"tea", 22, 0.0015, false}, {"cloth", 9, 0.0008, true}};
/** What each partner can make, in the order it learns to, and the price of one unit. feels: the tariff of yours that hurts it. */
struct Partner { const char *id, *name, *feels; std::vector<std::pair<std::string, double>> can; };
const Partner PARTNERS[] = {
    {"maluwa", "Maluwa", "tariff", {{"timber", 62}, {"food", 7.6}, {"tea", 16}, {"bricks", 104}}},
    {"norrhaven", "Norrhaven", "tarGoods", {{"timber", 84}, {"machines", 700}, {"bricks", 98}}},
    {"haelin", "Haelin", "tarGoods", {{"machines", 620}, {"timber", 92}, {"bricks", 110}}},
    {"umbeya", "Umbeya", "tarFood", {{"food", 7}, {"tea", 14}, {"timber", 78}, {"machines", 760}}},
};
template <class T> const T *look(const T *from, const T *to, const std::string &k) { for (; from != to; from++) if (k == from->good) return from; return nullptr; }
const Product *product(const std::string &g) { return look(std::begin(PRODUCTS), std::end(PRODUCTS), g); }
const Partner &partner(const std::string &k) {
  for (const auto &p : PARTNERS) if (k == p.id) return p;
  throw std::runtime_error("unknown partner: " + k);
}
WorldPrice &price(State &s, const std::string &g) {
  for (auto &p : s.eco.prices) if (p.good == g) return p;
  throw std::runtime_error("no world price for " + g);
}
const WorldPrice &price(const State &s, const std::string &g) { return price(const_cast<State &>(s), g); }
const Firm *maker(const State &s, const std::string &g) {
  const Product *p = product(g);
  if (p) for (const auto &f : s.firms) if (f.k == p->by) return &f;
  return nullptr;
}
template <class V, class T> bool has(const V &v, const T &x) { return std::find(v.begin(), v.end(), x) != v.end(); }
template <class V> const typename V::value_type &pick(State &s, const V &v) { return v.at(floorInt(next(s.rng) * v.size())); }
std::string tariffOn(const std::string &k) { return k == "tariff" ? "foreign cloth" : k == "tarFood" ? "foreign grain" : "foreign factory goods"; }
std::string noteOf(const std::string &g) { return g == "food" ? "grain" : g; }
} // namespace

/** Others copy what sells. A product earns less every year after the first. */
double edge(const State &s, const std::string &g) {
  const Firm *f = maker(s, g);
  return f ? std::max(0.45, 1 - 0.11 * std::max(0.0, (s.week - f->born.value_or(s.week)) / YEAR - 1)) : 1;
}
double priceNow(const State &s, const std::string &g) { return price(s, g).d; }
double basePrice(const std::string &g) { return product(g)->base; }
std::string makerOf(const std::string &g) { return product(g)->by; }
void exportDuty(State &s, const std::string &by, double value) { pay(s, by, "state", std::min(s.eco.money.at(by), (value * s.facts.rule("duty")) / 100), "Export duty"); }
bool isOpen(const std::string &g) { return look(std::begin(OPEN), std::end(OPEN), g); }
void bought(State &s, const std::string &g, double n) {
  const Open &o = *look(std::begin(OPEN), std::end(OPEN), g);
  double &h = s.eco.heat.at(g);
  h = std::min(2.5, h * (1 + o.heat * n));
  if (o.world) { double &d = price(s, g).d; d = std::min(1.7, d + (0.01 * n) / product(g)->norm); } // a buyer lifts a weak price a little
}
void sold(State &s, const std::string &g, double n) {
  const Open &o = *look(std::begin(OPEN), std::end(OPEN), g);
  double &h = s.eco.heat.at(g);
  if (o.world) { double &d = price(s, g).d; d = std::max(0.4, d - (0.01 * n) / product(g)->norm); }
  else h = std::max(0.5, h * (1 - std::min(0.4, o.heat * n)));
}
double quickPrice(const State &s, const std::string &g, double n) {
  const Open &o = *look(std::begin(OPEN), std::end(OPEN), g);
  return o.price * s.eco.heat.at(g) * (1 - (o.heat * std::min(n, 60.0)) / 2);
}

void worldPrices(State &s) {
  if (s.week % 4) return;
  for (auto &x : s.eco.prices) {
    const double a = next(s.rng), b = next(s.rng);
    const bool known = x.good == "cloth" ? s.mill.level > 0 || s.eco.sell["cloth"] : maker(s, x.good) != nullptr;
    const std::string n = goodName(x.good);
    if (x.bust > s.week) x.d += (0.45 - x.d) * 0.3;
    else if (x.boom > s.week) x.d += (1.6 - x.d) * 0.3;
    else {
      x.d += (1 - x.d) * 0.18 + (a - 0.5) * 0.16;
      if (s.week > std::max(x.bust, x.boom) + 20) {
        if (b < 0.045) {
          x.bust = s.week + 32;
          if (known) say(s, "The world is buying less " + n + ". The price will stay low for most of a year.", "bad");
        } else if (b > 0.945) {
          x.boom = s.week + 20;
          if (known) say(s, "Everyone wants " + n + ". The price is climbing, and it will not last.", "good");
        }
      }
    }
    x.d = clamp(x.d, 0.4, 1.7);
    x.history.push_back(jsRound(x.d * 100) / 100);
    if (x.history.size() > 36) x.history.erase(x.history.begin());
  }
}
double worldPrice(const State &s, const std::string &g) {
  // A plan that counts pieces gets pieces. Buyers abroad pay less for them.
  return product(g)->base * price(s, g).d * (g == "cloth" ? s.eco.world : edge(s, g)) * (s.plan() ? (s.facts.reformed("councils") ? 0.8 : 0.65) : 1);
}
double exportSale(State &s, const std::string &g, double n) {
  if (n < 1 || s.facts.quarantine) return 0;
  const Product &p = *product(g);
  const double w = n / p.norm, k = use(s, g, n), v = jsRound(k * worldPrice(s, g));
  pay(s, "abroad", p.by, v);
  exportDuty(s, p.by, v);
  double &d = price(s, g).d;
  d = std::max(0.4, d - 0.004 * w - 0.005 * std::max(0.0, w - 2));
  return k * (g == "cloth" ? 0.4 : 1);
}
double openPrice(const State &s, const std::string &g, double n) {
  const Open &o = *look(std::begin(OPEN), std::end(OPEN), g);
  const double p = o.price * (o.world ? price(s, g).d : 1) * s.eco.heat.at(g) * (1 + (o.heat * n) / 2);
  return p < 20 ? jsRound(p * 10) / 10 : jsRound(p);
}
void market(State &s) {
  Economy &e = s.eco;
  for (const auto &o : OPEN) {
    double &h = e.heat.at(o.good);
    h += (1 - h) * 0.03;
  }
  if (s.facts.quarantine) return; // no ship may land
  for (const auto &o : e.orders) {
    if (s.week < o.w) continue;
    make(s, o.g, o.n);
    const bool store = o.g == "fish" || o.g == "furniture" || o.g == "engines" || o.g == "appliances";
    if (store && !s.plan()) e.own.at(o.g) += o.n; // the town's own goods never mix with the factory's
    say(s, "A ship has brought " + std::to_string(o.n) + " " + (o.n == 1 && o.g == "machines" ? "machine" : goodName(o.g)) + " from the open market.", "good");
  }
  e.orders.erase(std::remove_if(e.orders.begin(), e.orders.end(), [&](const Order &o) { return s.week >= o.w; }), e.orders.end());
}
double quote(const State &s, const std::string &who, const std::string &good) {
  for (const auto &c : partner(who).can) {
    if (c.first != good) continue;
    const double v = c.second * s.eco.quote.at(who) * (1 + 0.12 * s.eco.depend.at(who)); // a partner you depend on asks for more
    return v < 20 ? jsRound(v * 10) / 10 : jsRound(v);
  }
  throw std::runtime_error(who + " cannot make " + good);
}

void develop(State &s) {
  Economy &e = s.eco;
  if (s.week % 12 == 0)
    for (auto &[k, wall] : e.walls) {
      const Partner &p = partner(k);
      const std::string feels = p.feels;
      const bool tied = std::any_of(e.deals.begin(), e.deals.end(), [&, &who = k](const Deal &d) { return d.who == who && d.cap; });
      const double mine = s.plan() ? 0 : s.facts.rule(p.feels), goal = tied ? 0 : clamp((mine - (feels == "tariff" ? 35 : 20)) * 0.9, 0, 50), was = wall;
      wall = jsRound(was + clamp(goal - was, -10, 10));
      if (wall >= 10 && was < 10) say(s, std::string(p.name) + " answers your tariff on " + tariffOn(feels) + " with one of its own. It takes " + std::to_string(static_cast<int>(wall)) + "% of what your goods earn there.", "bad");
      else if (wall < 5 && was >= 5) say(s, std::string(p.name) + " has dropped its tariff on your goods.", "good");
    }
  if (s.week < 60 || s.week % 36) return;
  auto &[k, own] = e.sells.at(floorInt(next(s.rng) * e.sells.size()));
  const Partner &p = partner(k);
  const std::string name = p.name;
  std::vector<std::string> more, free;
  for (const auto &c : p.can) if (!has(own, c.first)) more.push_back(c.first);
  for (const auto &g : own) {
    int sellers = 0;
    for (const auto &x : e.sells) sellers += has(x.second, g);
    if (sellers > 1 && !std::any_of(e.deals.begin(), e.deals.end(), [&, &who = k](const Deal &d) { return d.who == who && d.good == g; })) free.push_back(g);
  }
  if (own.size() < 2 && !more.empty()) {
    const std::string g = pick(s, more);
    own.push_back(g);
    say(s, name + " has learned a new trade. It now sells " + noteOf(g) + ", too.", "good");
    return;
  }
  if (!free.empty()) {
    const std::string g = pick(s, free);
    own.erase(std::remove(own.begin(), own.end(), g), own.end());
    say(s, name + " " + (g == "timber" ? "has felled its forests and sells no more timber" : "needs its " + noteOf(g) + " at home and sells no more") + ".", "bad");
    return;
  }
  auto &likes = e.likes.at(k);
  std::vector<std::string> other;
  for (const char *g : {"fish", "furniture", "engines", "appliances"}) if (!has(likes, std::string(g))) other.emplace_back(g);
  if (other.empty()) { next(s.rng); return; }
  const std::string g = pick(s, other), lost = likes.front();
  likes.erase(likes.begin());
  likes.push_back(g);
  say(s, name + " makes its own " + goodName(lost) + " now. It would rather buy " + goodName(g) + ".");
}

double homeMarket(State &s) {
  Economy &e = s.eco;
  double purse = 0, stands = 0, ships = 0;
  for (const auto &g : s.groups) purse += pay(s, g.id, "shop", std::min(std::max(0.0, e.money.at(g.id) - g.n * 150) * 0.012, g.n * 3.2));
  e.home["own"] = e.home["foreign"] = 0;
  // Richer and better schooled families spend less of it on fish, and more on furniture and motors
  for (const auto &g : s.groups) stands += standing(s, g) * g.n;
  const double up = clamp((stands / population(s) - 0.55) / 0.7, 0, 1);
  ships += sellHome(s, "fish", purse * (0.45 - 0.2 * up));
  ships += sellHome(s, "furniture", purse * (0.35 + 0.05 * up));
  ships += sellHome(s, "engines", purse * (0.2 + 0.15 * up));
  return ships;
}
/** Shops buy from your factory or from the ships, whichever is cheaper after your tariff. Cars only come by ship. */
double sellHome(State &s, const std::string &g, double cash) {
  Economy &e = s.eco;
  const Product *p = product(g);
  const Firm *f = maker(s, g);
  const bool here = f && f->hands > 0;
  const double t = s.facts.rule("tarGoods") / 100, base = p ? p->base : 900, sea = base * 0.82 * (1 + t), ours = base * 0.98, m = ours / sea, q = m * m * m * m, part = here ? q / (1 + q) : 1;
  const double w = here ? e.home[g] + cash * (1 - part) / ours : 0, k = p ? use(s, g, std::min(std::floor(w), e.goods.at(g) - (e.own.count(g) ? e.own.at(g) : 0))) : 0;
  if (p) e.home[g] = here ? std::min(3.0, w - k) : 0;
  if (const double v = jsRound(k * ours); v != 0) {
    pay(s, "shop", p->by, std::min(e.money.at("shop"), v));
    e.home["own"] += v;
  }
  const double from = cash * part * 0.85;
  pay(s, "shop", "abroad", std::min(e.money.at("shop"), from / (1 + t)));
  pay(s, "shop", "state", std::min(e.money.at("shop"), from - from / (1 + t)), "Tariff on factory goods");
  e.home["foreign"] += jsRound(from);
  return from / base;
}
} // namespace commcap
