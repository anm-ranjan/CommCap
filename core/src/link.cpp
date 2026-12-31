#include "link.hpp"
#include "households.hpp"
#include "ledger.hpp"
#include "people.hpp"
#include "profile.hpp"
#include "who.hpp"
#include "works.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr double WEEKLY = 0.006;  // of the families who are drawn as strongly as possible, how many leave in a week when there is a road
constexpr double TRACK = 0.15;    // the same on the old track, against the road
constexpr double SETTLED = 6;     // so much better must life be elsewhere before anybody thinks of it
constexpr double ROOF = 0.6;      // what a free home there adds for a family that has none here
constexpr double HOUSES = 12;     // loads of timber for two houses
constexpr double BREAD = 8;       // the usual price of a unit of food
constexpr int FEW = 14;           // a trade with so few households loses no more, as in the rest of the rules

bool free(const State &s, const Household &h) {
  return !h.speaks && !h.with && !h.guest && !h.care && !h.kind->is("pension") && !h.kind->owner() && s.group(h.group).n > FEW;
}
/** One household takes everything along. Money goes through the purse 'abroad' of both towns, so each of them still adds up alone. */
void move(State &a, State &b, size_t at) {
  Household h = a.houses->list[at];
  a.houses->list.erase(a.houses->list.begin() + static_cast<long>(at));
  Group &from = a.group(h.group), &to = b.group(h.group);
  from.n--, a.folk.left++;
  if (h.job == Job::Idle) from.out--;
  else if (h.job != Job::Own) {
    from.moved--;
    if (h.job == Job::Factory) from.firm = *from.firm - 1;
    if (h.job == Job::Service) from.serv = *from.serv - 1;
  }
  to.n++, b.folk.arrived++;
  if (!b.plan()) to.out++, h.job = Job::Idle; // it looks for work first
  else h.job = Job::Own;
  for (const int age : h.kids) from.kids[age]--, to.kids[age]++, a.folk.went++, b.folk.came++;
  const double all = h.savings + h.nest;
  a.eco.money.at(h.group) -= h.savings, a.eco.money.at("abroad") += all;
  b.eco.money.at(h.group) += h.savings, b.eco.money.at("abroad") -= all;
  if (h.nest != 0) a.eco.money.at("nest") -= h.nest, b.eco.money["nest"] += h.nest;
  // The town that is left loses what these people know, and learning() must not count them again
  const auto know = [&](State &s, double n) {
    Schooling &x = s.learn.adults;
    if (h.school & Basic) x.basic = std::max(0.0, x.basic + n);
    if (h.school & Trade) x.trade = std::max(0.0, x.trade + n);
    if (h.school & Degree) x.high = std::max(0.0, x.high + n);
    s.learn.n += static_cast<int>(n);
  };
  know(a, -1), know(b, 1);
  h.id = ++b.houses->last;
  h.home = h.at = -1, h.camp.clear(), h.work.clear(), h.owes = 0, h.barred = 0, h.leaves = false;
  b.houses->list.push_back(std::move(h));
}
} // namespace

double cartage(Passage p, bool timber) { return p == Passage::Road ? (timber ? 10 : 0.5) : (timber ? 70 : 4); }
namespace {
double grainCarts(Passage p) { return p == Passage::Road ? 180 : 15; }
constexpr double SHIP_GRAIN = 10; // what foreign grain costs from the ship, as in food()
constexpr double RAFT = 15, RAFTS = 60, LUMBER = 130; // a load on the river, how many a week, and how many on the road
void crossed(State &a, State &b, double n) { a.local->crossed += n, b.local->crossed += n; }
/** Money from a purse in one town into a purse in the other */
void across(State &a, const std::string &from, State &b, const std::string &to, double x) {
  x = std::min(jsRound(x), a.eco.money.at(from));
  a.eco.money.at(from) -= x, a.eco.money.at("abroad") += x, b.eco.money.at(to) += x, b.eco.money.at("abroad") -= x;
}
/** Capitalist side: the inland shops buy cloth from the mill in the port, or from a ship there. The more the port's own shops buy abroad, the more they do. */
void bringCloth(Link &l, State &port, State &up, size_t from, State &seat) {
  if (port.plan() || !port.local || !inland(up) || inland(port)) return;
  const Passage way = passage(l);
  const double each = cartage(way, false) / 2, most = clothCarts(way == Passage::Road ? grainCarts(way) : 0), world = 6.3 * port.eco.world, duty = world * port.facts.rule("tariff") / 100, cash = up.eco.money.at("shop") * 0.6;
  const double n = std::floor(std::min({up.local->order, most, cash / (std::max(port.mill.price, world + duty) + each)}));
  port.local->asked = std::floor(std::min(up.local->order, most) * (1 - port.mill.share));
  if (n < 1) return;
  const double own = std::floor(std::min(n * (1 - port.mill.share), std::max(0.0, port.eco.goods.at("cloth") - 200))), ship = n - own;
  if (own >= 1) use(port, "cloth", own);
  make(up, "cloth", n), l.cloth[from] += n, crossed(port, up, n * 0.1);
  across(up, "shop", port, "mill", own * port.mill.price);
  pay(up, "shop", "abroad", std::min(up.eco.money.at("shop"), jsRound(ship * world)));
  across(up, "shop", seat, "state", ship * duty);
  pay(up, "shop", "port", std::min(up.eco.money.at("shop"), jsRound(n * each)));
  up.local->cloth = (own * port.mill.price + ship * (world + duty)) / n + each;
}
/** Capitalist side: when bread runs short inland, merchants bring foreign grain from the ships in the port, on the carts that are still free. The shorter it is, the more they bring. */
void bringGrain(Link &l, State &port, State &up, size_t from, State &seat, double loaded) {
  if (port.plan() || !port.local || !inland(up) || inland(port)) return;
  const Passage way = passage(l);
  const double each = cartage(way, false), duty = SHIP_GRAIN * port.facts.rule("tarFood") / 100;
  const double missing = (kept(up) * mouths(up) - up.eco.goods.at("food")) * 0.5, cash = up.eco.money.at("shop") * 0.6;
  const double n = std::floor(std::min({missing, grainCarts(way) - loaded, cash / (SHIP_GRAIN + duty + each)}));
  if (!(n >= 1)) return;
  make(up, "food", n), l.grain[from] += n, crossed(port, up, n * 0.3);
  pay(up, "shop", "abroad", n * SHIP_GRAIN);
  across(up, "shop", seat, "state", n * duty);
  pay(up, "shop", "port", std::min(up.eco.money.at("shop"), jsRound(n * each)));
  if (n >= 20) tell(up, "shipgrain", "Bread is short, so merchants bring foreign grain up from the coast.", "note", {}, 48);
}
/** Timber that merchants leave in the pile: what the building sites of the town still need beyond its own yard, and enough for the next houses */
double spoken(const State &s) {
  double n = -s.eco.goods.at("timber");
  for (const auto &p : s.projects) {
    const double all = findPlan(p.plan)->needs("timber");
    n += all - std::floor(all * p.paid / 4);
  }
  return std::max(0.0, n) + HOUSES;
}
/** The larger the difference between the prices, the more is sent. The town that sends keeps some weeks of bread, and timber for its own buildings. */
void trade(Link &l, State &a, State &b, size_t from, bool timber) {
  const Passage way = passage(l);
  if (!a.local || !b.local) return;
  if (!timber) a.local->carts = grainCarts(way);
  if (a.plan() && !timber) { // the state sends what you have ordered
    const double n = a.local->parcel;
    if (n >= 1) make(b, "food", n), a.local->parcel = 0, l.grain[from] += n, crossed(a, b, n * 0.3);
    const double c = a.local->bales;
    if (c >= 1) make(b, "cloth", c), a.local->bales = 0, l.cloth[from] += c, crossed(a, b, c * 0.1);
    return;
  }
  const auto price = [&](const State &s) { return timber ? s.local->timber : BREAD * s.local->grain; };
  const bool raft = timber && inland(a) && way == Passage::Track; // timber floats down the river, but nothing floats up
  const double each = raft ? RAFT : cartage(way, timber), carts = raft ? RAFTS : way == Passage::Road ? (timber ? (inland(a) ? LUMBER : 14) : grainCarts(way)) : (timber ? 1 : grainCarts(way)), gain = price(b) - price(a) - each;
  double n = std::floor(carts * clamp(gain / (timber ? (inland(a) ? 12 : 30) : 2), 0, 1));
  n = std::min(n, timber ? std::max(0.0, a.local->pile - spoken(a)) : std::floor(a.eco.goods.at("food") - kept(a) * mouths(a)));
  if (!a.plan()) n = std::min(n, std::floor(b.eco.money.at("shop") * (inland(a) ? 0.5 : 0.2) / (price(a) + each)));
  if (!(n >= 1)) return;
  if (!a.plan()) { // on the communist side both ends belong to the state
    const double paid = jsRound(n * price(a));
    b.eco.money.at("shop") -= paid, b.eco.money.at("abroad") += paid;
    a.eco.money.at("abroad") -= paid, a.eco.money.at(timber ? seller(a) : "shop") += paid;
    pay(b, "shop", "port", n * each);
  }
  if (timber) crossed(a, b, n * 2);
  else crossed(a, b, n * 0.3);
  if (timber) a.local->pile -= n, a.local->sent += n, b.local->pile += n, b.local->got += n, l.timber[from] += n;
  else use(a, "food", n), make(b, "food", n), l.grain[from] += n;
}
} // namespace
void shareDeal(const Link &l, const State &port, State &up) {
  if (!inland(up) || !port.local || port.plan()) return;
  up.local->deal = up.local->reach = 0;
  const Passage way = passage(l);
  if (way == Passage::Apart) return;
  for (const auto &d : port.eco.deals) if (d.good == "food") up.local->deal = d.size, up.local->reach = grainCarts(way) / grainCarts(Passage::Road);
}
Passage passage(const Link &l) { return l.apart ? Passage::Apart : l.road ? Passage::Road : Passage::Track; }
double pull(const State &from, const Household &h, const State &to) {
  if (!free(from, h)) return 0;
  const Group &there = to.group(h.group);
  const double gain = clamp((there.mood.value_or(50) - h.mood - SETTLED) / 40, 0, 1), roof = h.home < 0 && h.camp.empty() ? ROOF * room(to) : 0, work = clamp(1 - 4.0 * there.out / there.n, 0.1, 1);
  const double n = population(to), home = clamp(1 - 5 * std::max(0.0, n - homes(to)) / n, 0.1, 1); // the shorter homes are there, the fewer come. Never nobody.
  return std::min(1.0, gain + roof) * work * home;
}
void link(Link &l, State &a, State &b) {
  const Passage way = passage(l);
  if (way == Passage::Apart || !a.houses || !b.houses || !a.over.isNull() || !b.over.isNull() || a.facts.closed || b.facts.closed || a.facts.quarantine != 0 || b.facts.quarantine != 0) return;
  if (a.local && b.local) a.local->crossed = b.local->crossed = 0;
  const std::array<double, 2> before = l.grain;
  for (const bool timber : {false, true}) trade(l, a, b, 0, timber), trade(l, b, a, 1, timber);
  const std::array<double, 2> loaded{l.grain[0] - before[0], l.grain[1] - before[1]};
  bringGrain(l, a, b, 0, a, loaded[0]), bringGrain(l, b, a, 1, a, loaded[1]);
  bringCloth(l, a, b, 0, a), bringCloth(l, b, a, 1, a);
  State *town[] = {&a, &b};
  std::array<std::vector<double>, 2> draw; // both sides look at each other before anybody leaves
  std::array<double, 2> sum{};
  for (int i = 0; i < 2; i++) for (const auto &h : town[i]->houses->list) draw[i].push_back(pull(*town[i], h, *town[1 - i])), sum[i] += draw[i].back();
  std::array<std::vector<int>, 2> go;
  for (int i = 0; i < 2; i++) {
    l.due[i] += sum[i] * WEEKLY * (way == Passage::Road ? 1 : TRACK);
    for (; l.due[i] >= 1; l.due[i]--) {
      if (!(sum[i] > 0)) continue;
      double x = next(l.rng) * sum[i];
      for (size_t k = 0; k < draw[i].size(); k++) {
        if (draw[i][k] == 0 || (x -= draw[i][k]) > 0) continue;
        go[i].push_back(town[i]->houses->list[k].id);
        sum[i] -= draw[i][k], draw[i][k] = 0;
        break;
      }
    }
  }
  if (go[0].empty() && go[1].empty()) return;
  for (int i = 0; i < 2; i++) for (const int id : go[i]) {
    auto &list = town[i]->houses->list;
    const auto h = std::find_if(list.begin(), list.end(), [&](const Household &x) { return x.id == id; });
    if (!free(*town[i], *h)) continue; // the last of its trade who could go has gone
    l.left[i]++, l.homeless[i] += h->home < 0, l.jobless[i] += h->job == Job::Idle;
    move(*town[i], *town[1 - i], static_cast<size_t>(h - list.begin()));
  }
  follow(a), follow(b);
}
Link Link::read(const Json &j) {
  Link l;
  const auto two = [&](const char *k, auto &to) { if (const Json *x = j.find(k)) for (size_t i = 0; i < 2; i++) to[i] = static_cast<std::remove_reference_t<decltype(to[0])>>(x->items.at(i).number()); };
  if (const Json *x = j.find("rng")) l.rng = static_cast<int32_t>(x->number());
  if (const Json *x = j.find("road")) l.road = x->integer();
  l.apart = j.truth("apart");
  two("due", l.due), two("left", l.left), two("homeless", l.homeless), two("jobless", l.jobless), two("grain", l.grain), two("timber", l.timber), two("cloth", l.cloth);
  if (const Json *x = j.find("building")) l.building = x->integer();
  if (const Json *x = j.find("before")) l.before = *x;
  if (const Json *x = j.find("after")) l.after = *x;
  return l;
}
Json Link::write() const {
  Json j = Json::object();
  const auto two = [](const auto &x) { Json r = Json::array(); r.items = {Json(x[0]), Json(x[1])}; return r; };
  j["rng"] = static_cast<int>(rng), j["road"] = road;
  if (apart) j["apart"] = true;
  if (building) j["building"] = building;
  if (!before.isNull()) j["before"] = before;
  if (!after.isNull()) j["after"] = after;
  j["due"] = two(due), j["left"] = two(left), j["homeless"] = two(homeless), j["jobless"] = two(jobless), j["grain"] = two(grain), j["cloth"] = two(cloth), j["timber"] = two(timber);
  return j;
}
} // namespace commcap
