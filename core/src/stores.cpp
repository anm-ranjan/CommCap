#include "stores.hpp"
#include "firms.hpp"
#include "goods.hpp"
#include "ledger.hpp"
#include "places.hpp"
#include "who.hpp"
#include "works.hpp"
#include <algorithm>
#include <cmath>

namespace commcap {
namespace {
constexpr double LOADING = 6, PACE = 40;       // minutes to load and unload, and steps a cart makes in a minute
constexpr double FERRY = 20, FERRIES = 10;     // minutes at the river, as for people
constexpr double WEEK = 28;                    // cart minutes in a week. A measure of this model, not of real days.
constexpr double WEEKS = 1.5;                  // how far ahead a shop orders
constexpr double CREW = 3;                     // people of the harbour for one cart, communist side
constexpr double BREAD = 0.7;                   // of the carts go to bread first. The rest is shared, so that nothing stops completely.
constexpr double LEAST = 3;                    // carts that are always there
const char *const SHOPPED[] = {"food", "cloth", "tea"};

bool firmLot(const State &s, const std::string &k, int &lot) { for (const auto &f : s.firms) if (f.k == k) { lot = f.lot; return true; } return false; }
/** The buildings a spot means. The harbour is there when nothing else is. */
std::vector<int> lotsOf(const State &s, const Spot &at) {
  if (at.lot >= 0) return {at.lot};
  int lot = -1;
  if (firmLot(s, at.kind, lot)) return {lot};
  std::vector<int> out;
  for (const auto &l : s.lots) if (l.on && l.kind == at.kind) out.push_back(l.id);
  if (out.empty()) for (const auto &l : s.lots) if (l.kind == "harbour") return {l.id};
  return out;
}
Store &store(State &s, int lot) {
  auto &list = s.stores->list;
  const auto i = std::lower_bound(list.begin(), list.end(), lot, [](const Store &x, int l) { return x.lot < l; });
  if (i != list.end() && i->lot == lot) return *i;
  return *list.insert(i, Store{lot, {}, {}, 0, 0, {}});
}
const Store *seek(const State &s, int lot) { for (const auto &x : s.stores->list) if (x.lot == lot) return &x; return nullptr; }
double have(const Store &x, const std::string &g) { const auto i = x.goods.find(g); return i == x.goods.end() ? 0 : i->second; }
/** Whole shares of a whole sum that add up, by weight */
std::vector<double> shares(double sum, const std::vector<double> &weight) {
  double all = 0, run = 0, given = 0;
  for (const double w : weight) all += w;
  std::vector<double> out;
  for (const double w : weight) {
    run += all > 0 ? w : 1;
    const double to = jsRound(sum * run / (all > 0 ? all : static_cast<double>(weight.size())));
    out.push_back(to - given);
    given = to;
  }
  return out;
}
/** Wet or broken roads slow the carts, paved streets help them */
double slow(const State &s) { return (1 + std::max(0.0, 75 - s.facts.roads) / 75) * (s.facts.paved ? 0.85 : 1); }
double minutesOf(const State &s, const Haul &h) { return h.trips * LOADING + h.dry * slow(s) + (s.facts.linked() ? 0 : h.water * (s.facts.ferry2 ? FERRIES : FERRY)); }
Haul trip(const State &s, const std::string &good, double n, int from, int to) {
  if (from == to || n <= 0) return {};
  const Way w = wayBetween(*s.map, from, to);
  const double loads = n / goodOf(good).load;
  return {loads, 2 * loads * (w.steps - w.water) / PACE, w.water ? 2 * loads : 0};
}
void add(Haul &a, const Haul &b) { a.trips += b.trips, a.dry += b.dry, a.water += b.water; }
/** Remembers a trip for the picture. The same way for the same good counts together. */
void note(std::vector<Load> &list, const std::string &good, int from, int to, double n) {
  if (n <= 0 || from == to) return;
  for (auto &l : list) if (l.good == good && l.from == from && l.to == to) { l.n += n; return; }
  list.push_back({good, from, to, n});
}
/** The goods that ought to be on the road this week, everybody looking at the same stores */
std::vector<Load> orders(const State &s) {
  std::vector<Load> out;
  const int quay = lotsOf(s, "harbour").front();
  for (const auto &g : GOODS) {
    struct Aim { int lot; double n; };
    std::vector<Aim> aims;
    double pool = 0, asked = 0, away = 0; // away: what has to lie at the harbour
    std::vector<std::pair<int, double>> from;
    for (const auto &x : s.stores->list) {
      const auto shelf = x.shelves.find(g.id);
      if (shelf == x.shelves.end()) { if (const double n = have(x, g.id); n > 0) from.emplace_back(x.lot, n), pool += n; continue; }
      if (const double n = std::max(0.0, std::ceil(shelf->second.want * WEEKS) - have(x, g.id)); n > 0) aims.push_back({x.lot, n}), asked += n;
    }
    for (const auto &d : s.eco.deals) if (d.give == g.id) away += d.amount;
    const auto sells = s.eco.sell.find(g.id);
    if (g.store != 0) away = pool; // factory goods wait for their ship at the harbour
    else if (std::string(g.id) == "cloth") away += sells != s.eco.sell.end() && sells->second ? 60 : 0;
    else if (std::string(g.id) == "bricks" && away > 0) away += 20;
    if (pool <= 0 || asked + away <= 0) continue;
    const double part = std::min(1.0, pool / (asked + away));
    double keep = std::floor(away * part);
    for (auto &f : from) if (f.first == quay) { const double n = std::min(f.second, keep); f.second -= n, keep -= n; }
    if (keep > 0) aims.push_back({quay, keep});
    for (auto &a : aims) {
      double left = a.lot == quay ? a.n : std::floor(a.n * part);
      while (left > 0) {
        std::pair<int, double> *best = nullptr;
        double way = 0;
        for (auto &f : from) if (f.second > 0 && f.first != a.lot) if (const double x = minutesOf(s, trip(s, g.id, g.load, f.first, a.lot)); !best || x < way) best = &f, way = x;
        if (!best) break;
        const double n = std::min(left, best->second);
        out.push_back({g.id, best->first, a.lot, n});
        best->second -= n, left -= n;
      }
    }
  }
  return out;
}
void carry(State &s, const Load &m, double n) {
  if (n <= 0) return;
  store(s, m.from).goods[m.good] -= n;
  store(s, m.to).goods[m.good] += n;
}
/** Everything a shop has room for is on its list, also what it has never sold */
void openShops(State &s) { for (const int l : lotsOf(s, "shop")) for (const char *g : SHOPPED) store(s, l).shelves.try_emplace(g); }
Haul haulOf(const Json &j) { return {j.at("trips").number(), j.at("dry").number(), j.at("water").number()}; }
std::vector<Load> loadsOf(const Json *j) {
  std::vector<Load> out;
  if (j) for (const auto &l : j->items) out.push_back({l.items[0].text(), l.items[1].integer(), l.items[2].integer(), l.items[3].number()});
  return out;
}
Json jsonOf(const std::vector<Load> &list) {
  Json j = Json::array();
  for (const auto &l : list) { Json x = Json::array(); x.items = {l.good, l.from, l.to, l.n}; j.items.push_back(std::move(x)); }
  return j;
}
Json jsonOf(const Haul &h) { Json j = Json::object(); j["trips"] = h.trips, j["dry"] = h.dry, j["water"] = h.water; return j; }
} // namespace

double carts(const State &s) {
  double n = s.stores->carts;
  if (s.plan()) { n = 0; for (const auto &c : crews(s)) if (c.first == "port") n = c.second / CREW; }
  n = std::max(LEAST, n);
  return s.facts.strike && s.facts.strike->at == "port" ? n * 0.5 : n; // farmers and shopkeepers drive the rest
}
double cartStrain(const State &s) { return s.stores ? minutesOf(s, s.stores->asked) / (carts(s) * WEEK) : 0; }
void relieve(State &s, double before) {
  if (!s.stores) return;
  const auto undone = [](double x) { return std::max(0.0, 1 - 1 / std::max(x, 0.01)); };
  const double now = cartStrain(s), part = before <= 0 ? 1 : undone(before) > 0.02 ? undone(now) / undone(before) : now / before;
  for (auto &x : s.stores->list) for (auto &q : x.shelves) { const double less = q.second.late * (1 - std::min(1.0, part)); q.second.late -= less, q.second.lack -= std::min(q.second.lack, less); }
}

/** The nearest shop on foot. It also says to which street a family belongs, so a new tram must not change it. */
int shopOf(const State &s, const Household &h) {
  const Stores &x = *s.stores;
  const int key = s.facts.linked() + 2 * s.facts.ferry2, home = homeLot(s, h);
  if (x.nearKey != key) x.near.clear(), x.nearKey = key;
  if (home >= static_cast<int>(x.near.size())) x.near.resize(home + 1, -2);
  if (home >= 0 && x.near[home] != -2) return x.near[home];
  int best = -1;
  double way = 0;
  for (const auto &l : s.lots) {
    if (l.kind != "shop" || !l.on) continue;
    if (home < 0) { if (best < 0 || l.d == district(s, h)) best = l.id; if (l.d == district(s, h)) break; continue; }
    if (const double m = onFoot(s, home, l.id); best < 0 || m < way) best = l.id, way = m;
  }
  if (home >= 0) x.near[home] = best;
  return best;
}
const Shelf *shelfOf(const State &s, const Household &h, const std::string &good) {
  if (!s.stores) return nullptr;
  const Store *x = seek(s, shopOf(s, h));
  if (!x) return nullptr;
  const auto q = x->shelves.find(good);
  return q == x->shelves.end() ? nullptr : &q->second;
}
double filled(const State &s, const Household &h, const std::string &good) { const Shelf *q = shelfOf(s, h, good); return q ? q->fill : 1; }

double stocked(const State &s, const std::string &good, const Spot &at) {
  if (!s.stores) return s.eco.goods.at(good);
  double n = 0;
  for (const int l : lotsOf(s, at)) if (const Store *x = seek(s, l)) n += have(*x, good);
  return n;
}
void land(State &s, const std::string &good, double n, const Spot &at) {
  if (!s.stores || n == 0) return;
  const auto lots = lotsOf(s, at);
  const auto part = shares(n, std::vector<double>(lots.size(), 1));
  for (size_t i = 0; i < lots.size(); i++) store(s, lots[i]).goods[good] += part[i];
}
double promised(const State &s, const std::string &good) {
  double n = 0;
  for (const auto &d : s.eco.deals) if (d.give == good) n += d.amount;
  return n;
}
void fetch(State &s, const std::string &good, double n, const Spot *near, bool owed) {
  if (!s.stores || n <= 0) return;
  const std::vector<int> aim = near ? lotsOf(s, *near) : std::vector<int>{};
  struct From { Store *x; double way; int to; int rank; double n; }; // rank: free goods first, then what a partner waits for, then the shops
  const int quay = lotsOf(s, "harbour").front();
  std::vector<From> from;
  for (auto &x : s.stores->list) {
    if (have(x, good) <= 0) continue;
    From f{&x, -have(x, good), -1, near && x.shelves.count(good) ? 2 : 0, have(x, good)};
    for (size_t i = 0; i < aim.size(); i++) if (const double m = minutesOf(s, trip(s, good, 1, x.lot, aim[i])); !i || m < f.way) f.way = m, f.to = aim[i];
    if (const double kept = owed || x.lot != quay ? 0 : std::min(f.n, promised(s, good)); kept > 0) {
      From last = f;
      last.rank = 1, last.n = kept, f.n -= kept;
      from.push_back(last);
    }
    from.push_back(f);
  }
  std::stable_sort(from.begin(), from.end(), [&](const From &a, const From &b) { return a.rank != b.rank ? a.rank < b.rank : a.way < b.way; });
  for (const auto &f : from) {
    if (n <= 0) break;
    const double k = std::min(n, f.n);
    f.x->goods[good] -= k;
    n -= k;
    if (f.to >= 0) add(s.stores->booked, trip(s, good, k, f.x->lot, f.to)), note(s.stores->next, good, f.x->lot, f.to, k);
  }
}

void customers(State &s, const std::string &good, double total, const std::function<double(const Who &)> &weight) {
  openShops(s);
  std::map<int, double> by;
  for (const auto &x : s.stores->list) if (x.shelves.count(good)) by[x.lot] = 0;
  for (const auto &h : s.houses->list) if (const int l = shopOf(s, h); l >= 0) by[l] += weight(whoIs(s, h));
  std::vector<double> w;
  for (const auto &x : by) w.push_back(x.second);
  const auto part = shares(total, w);
  size_t i = 0;
  for (const auto &x : by) store(s, x.first).shelves[good].want = part[i++];
}
double counter(State &s, const std::string &good, double staff) {
  double all = 0, elsewhere = 0;
  for (const auto &x : s.stores->list) if (!x.shelves.count(good)) elsewhere += have(x, good);
  for (auto &x : s.stores->list) {
    const auto q = x.shelves.find(good);
    if (q == x.shelves.end()) continue;
    Shelf &shelf = q->second;
    const double asks = std::ceil(shelf.want * staff), got = std::min(asks, have(x, good)), late = std::min(asks - got, elsewhere);
    elsewhere -= late;
    x.goods[good] -= got;
    all += got;
    shelf.fill = shelf.want > 0 ? std::min(1.0, got / shelf.want) : 1;
    shelf.lack = fine(shelf.lack + (1 - shelf.fill - shelf.lack) * 0.16);
    shelf.late = fine(std::min(shelf.lack, shelf.late + ((shelf.want > 0 ? late / shelf.want : 0) - shelf.late) * 0.16));
  }
  s.eco.goods.at(good) -= all, s.eco.used.at(good) += all;
  return all;
}
void rob(State &s, Store &x, const std::string &good, double n) {
  n = std::min(n, have(x, good));
  if (n <= 0) return;
  x.goods[good] -= n, s.eco.goods.at(good) -= n, s.eco.used.at(good) += n;
}
void haul(State &s) {
  if (!s.stores) return;
  Stores &x = *s.stores;
  openShops(s);
  const auto list = orders(s);
  Haul bread, rest;
  for (const auto &m : list) add(m.good == "food" ? bread : rest, trip(s, m.good, m.n, m.from, m.to));
  x.asked = x.booked, add(x.asked, bread), add(x.asked, rest);
  const double all = carts(s) * WEEK, free = std::max(all * 0.3, all - minutesOf(s, x.booked)), first = minutesOf(s, bread), then = minutesOf(s, rest);
  const double eat = first > 0 ? std::min(1.0, std::max(free * BREAD, free - then) / first) : 1, other = then > 0 ? clamp((free - first * eat) / then, 0, 1) : 1;
  x.loads = std::move(x.next), x.next.clear();
  for (const auto &m : list) {
    const double n = jsRound(m.n * (m.good == "food" ? eat : other));
    carry(s, m, n), note(x.loads, m.good, m.from, m.to, n);
  }
  x.booked = {};
  const double now = minutesOf(s, x.asked) / WEEK;
  if (!s.plan()) x.carts = fine(std::max(LEAST, x.carts + (now * 1.15 - x.carts) * (now * 1.15 > x.carts ? 0.12 : 0.02))); // carters come where goods wait, and leave slowly
  if (now > carts(s) * 1.15) tell(s, "carts", "Goods are waiting for carts. " + std::string(s.plan() ? "Too few people work at the harbour to carry them." : "More carters are on their way, but it takes weeks."), "bad", {}, 48);
  for (const auto &q : x.list) for (const auto &shelf : q.shelves) if (shelf.second.late > 0.25)
    tell(s, "emptyshop", "The shop in " + districtName(s.lot(q.lot)->d) + " has too little " + goodName(shelf.first) + ". There is enough in town, but the carts do not bring it.", "bad", {}, 48);
}
void stock(State &s) {
  if (!s.houses || !s.map) return;
  s.stores = Stores{};
  for (const auto &g : GOODS) {
    const auto own = s.eco.own.find(g.id);
    const double all = s.eco.goods.at(g.id), here = own == s.eco.own.end() ? 0 : std::min(all, own->second);
    land(s, g.id, here, "harbour");
    land(s, g.id, all - here, std::string(g.id) == "food" ? "farm" : std::string(g.id) == "bricks" ? "kiln" : *g.maker ? g.maker : "harbour");
  }
  double mouths = 0;
  for (const auto &w : everybody(s)) mouths += w.eats;
  customers(s, "food", jsRound(mouths), [](const Who &w) { return w.eats; });
  customers(s, "cloth", population(s), [](const Who &) { return 1.0; });
  for (const auto &m : orders(s)) carry(s, m, m.n); // as if it had always been like this
  Haul usual;
  const int quay = lotsOf(s, "harbour").front(), farm = lotsOf(s, "farm").front();
  for (const auto &q : s.stores->list) for (const auto &shelf : q.shelves) for (const auto &[from, part] : {std::pair{farm, 0.8}, {quay, 0.2}}) // most grain comes from the farms, over the river
    add(usual, trip(s, shelf.first, shelf.second.want * part, shelf.first == "food" ? from : quay, q.lot));
  add(usual, trip(s, "bricks", s.kilnJobs * 0.5, lotsOf(s, "kiln").front(), quay)); // bricks are sold abroad
  s.stores->carts = std::max(LEAST, 1.15 * minutesOf(s, usual) / WEEK);
}

std::vector<std::string> misplacedGoods(const State &s) {
  std::vector<std::string> out;
  if (!s.stores) { if (s.houses && s.map) out.push_back("the goods have no place"); return out; }
  for (const auto &g : GOODS) {
    double all = 0;
    for (const auto &x : s.stores->list) {
      const double n = have(x, g.id);
      if (n < 0 || n != std::floor(n)) out.push_back("lot " + std::to_string(x.lot) + " holds an impossible amount of " + g.id);
      all += n;
    }
    if (all != s.eco.goods.at(g.id)) out.push_back(std::string(g.id) + ": " + whole(all) + " in the stores instead of " + whole(s.eco.goods.at(g.id)));
  }
  for (const auto &x : s.stores->list) for (const auto &q : x.shelves) if (!(q.second.lack >= 0 && q.second.lack <= 1 && q.second.late >= 0 && q.second.late <= q.second.lack)) out.push_back("lot " + std::to_string(x.lot) + " has an impossible shelf for " + q.first);
  for (const auto &x : s.stores->list) if (!(x.theft >= 0 && x.theft <= 1 && x.shut >= 0 && x.shut <= 0.5) || (x.shelves.empty() && x.theft + x.shut > 0) || (s.plan() && x.shut > 0)) out.push_back("lot " + std::to_string(x.lot) + " has impossible thieves or shutters");
  return out;
}

Stores Stores::read(const Json &j) {
  Stores x;
  x.carts = j.at("carts").number(), x.asked = haulOf(j.at("asked")), x.booked = haulOf(j.at("booked"));
  x.loads = loadsOf(j.find("loads")), x.next = loadsOf(j.find("next"));
  for (const auto &r : j.at("list").items) {
    Store t;
    t.lot = r.at("lot").integer();
    for (const auto &g : r.at("goods").members) t.goods[g.first] = g.second.number();
    if (const Json *q = r.find("shelves")) for (const auto &g : q->members) t.shelves[g.first] = {g.second.at("want").number(), g.second.at("lack").number(), g.second.at("late").number()};
    if (const Json *v = r.find("theft")) t.theft = v->number();
    if (const Json *v = r.find("shut")) t.shut = v->number();
    if (const Json *v = r.find("taken")) for (const auto &g : v->members) t.taken[g.first] = g.second.number();
    x.list.push_back(std::move(t));
  }
  return x;
}
Json Stores::write() const {
  Json j = Json::object(), rows = Json::array();
  j["carts"] = carts, j["asked"] = jsonOf(asked), j["booked"] = jsonOf(booked), j["loads"] = jsonOf(loads);
  if (!next.empty()) j["next"] = jsonOf(next);
  for (const auto &x : list) {
    Json r = Json::object(), g = Json::object();
    r["lot"] = x.lot;
    for (const auto &n : x.goods) if (n.second != 0) g[n.first] = n.second;
    r["goods"] = std::move(g);
    if (!x.shelves.empty()) {
      Json q = Json::object();
      for (const auto &n : x.shelves) { Json k = Json::object(); k["want"] = n.second.want, k["lack"] = n.second.lack, k["late"] = n.second.late; q[n.first] = std::move(k); }
      r["shelves"] = std::move(q);
    }
    if (x.theft > 0) r["theft"] = x.theft;
    if (x.shut > 0) r["shut"] = x.shut;
    Json part = Json::object();
    for (const auto &n : x.taken) if (n.second > 0) part[n.first] = n.second;
    if (!part.members.empty()) r["taken"] = std::move(part);
    rows.items.push_back(std::move(r));
  }
  j["list"] = std::move(rows);
  return j;
}
} // namespace commcap
