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
constexpr double BREAD = 8;       // the usual price of a unit of food
constexpr double KEEP = 2; // weeks of bread that no merchant takes away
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
/** The larger the difference between the prices, the more is sent. The town that sends keeps two weeks of bread. */
void trade(Link &l, State &a, State &b, size_t from, bool timber) {
  const Passage way = passage(l);
  if (!a.local || !b.local) return;
  if (!timber) a.local->carts = grainCarts(way);
  if (a.plan() && !timber) { // the state sends what you have ordered
    const double n = a.local->parcel;
    if (n >= 1) make(b, "food", n), a.local->parcel = 0, l.grain[from] += n;
    return;
  }
  const auto price = [&](const State &s) { return timber ? s.local->timber : BREAD * s.local->grain; };
  const double each = cartage(way, timber), carts = way == Passage::Road ? (timber ? 14 : grainCarts(way)) : (timber ? 1 : grainCarts(way)), gain = price(b) - price(a) - each;
  double n = std::floor(carts * clamp(gain / (timber ? 30 : 2), 0, 1));
  n = std::min(n, timber ? a.local->pile : std::floor(a.eco.goods.at("food") - KEEP * mouths(a)));
  if (!a.plan()) n = std::min(n, std::floor(b.eco.money.at("shop") * 0.2 / (price(a) + each)));
  if (!(n >= 1)) return;
  if (!a.plan()) { // on the communist side both ends belong to the state
    const double paid = jsRound(n * price(a));
    b.eco.money.at("shop") -= paid, b.eco.money.at("abroad") += paid;
    a.eco.money.at("abroad") -= paid, a.eco.money.at(timber ? seller(a) : "shop") += paid;
    pay(b, "shop", "port", n * each);
  }
  if (timber) a.local->pile -= n, a.local->sent += n, b.local->pile += n, b.local->got += n, l.timber[from] += n;
  else use(a, "food", n), make(b, "food", n), l.grain[from] += n;
}
} // namespace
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
  for (const bool timber : {false, true}) trade(l, a, b, 0, timber), trade(l, b, a, 1, timber);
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
  two("due", l.due), two("left", l.left), two("homeless", l.homeless), two("jobless", l.jobless), two("grain", l.grain), two("timber", l.timber);
  return l;
}
Json Link::write() const {
  Json j = Json::object();
  const auto two = [](const auto &x) { Json r = Json::array(); r.items = {Json(x[0]), Json(x[1])}; return r; };
  j["rng"] = static_cast<int>(rng), j["road"] = road;
  if (apart) j["apart"] = true;
  j["due"] = two(due), j["left"] = two(left), j["homeless"] = two(homeless), j["jobless"] = two(jobless), j["grain"] = two(grain), j["timber"] = two(timber);
  return j;
}
} // namespace commcap
