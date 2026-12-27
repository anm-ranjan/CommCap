#include "deals.hpp"
#include "firms.hpp"
#include "ledger.hpp"
#include "prices.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr double LIMIT_DEBT = -8000;
constexpr std::array<Partner, 4> PARTNERS = {{{"maluwa", "Maluwa", "tariff", {"access", "bricks", ""}}, {"norrhaven", "Norrhaven", "tarGoods", {"cloth", "bricks", "access"}}, {"haelin", "Haelin", "tarGoods", {"bricks", "cloth", "access"}}, {"umbeya", "Umbeya", "tarFood", {"bricks", "cloth", "access"}}}};
struct Load { const char *good; std::array<double, 3> sizes; };
constexpr Load LOADS[] = {{"timber", {6, 12, 20}}, {"machines", {1, 2, 3}}, {"food", {120, 240, 400}}, {"bricks", {15, 30, 50}}, {"tea", {60, 120, 240}}};
const Partner *partner(const std::string &k) { for (const auto &p : PARTNERS) if (k == p.id) return &p; return nullptr; }
bool in(const std::vector<std::string> &v, const std::string &x) { return std::find(v.begin(), v.end(), x) != v.end(); }
const std::vector<std::string> &sells(const State &s, const std::string &who) {
  for (const auto &x : s.eco.sells) if (x.first == who) return x.second;
  throw std::runtime_error("unknown partner: " + who);
}
double wall(const State &s, const std::string &who) {
  for (const auto &x : s.eco.walls) if (x.first == who) return x.second;
  throw std::runtime_error("unknown partner: " + who);
}
bool factoryGood(const std::string &g) { return g == "fish" || g == "furniture" || g == "engines" || g == "appliances"; }
double amountOf(const std::string &offer) { return offer == "cloth" ? 60 : offer == "bricks" ? 28 : offer == "fish" ? 40 : offer == "furniture" ? 20 : offer == "engines" ? 8 : offer == "appliances" ? 30 : 0; }
/** What the partner gains from the offer itself, and why that may not be enough */
void weighOffer(const State &s, const std::string &who, const std::string &offer, const std::string &good, double &gain, std::string &why) {
  const Mill &m = s.mill;
  const Economy &e = s.eco;
  const std::string &want = e.wants.at(who);
  if (offer == "access10" || offer == "access30") {
    const bool most = offer == "access10", low = s.facts.rule(feels(who).c_str()) <= (most ? 10 : 30);
    const double v = most ? 42 : 24;
    gain += want == "access" ? (low ? v * 0.5 : v) : 4;
    if (want != "access") why = "We have buyers enough for now.";
    else if (gain < 0) why = low ? "You already let our goods in. A promise to keep doing it is worth something, but not this much." : std::string("At 30% our goods still cost too much in your shops. Go lower, or ask for less ") + goodName(good) + ".";
  }
  if (offer == "cloth") {
    const double late = std::min(6, s.week / 110 + 1) - m.level;
    gain += want == "cloth" ? (late <= 0 ? 38 : late == 1 ? 14 : -4) : 3;
    if (want != "cloth") why = "We have cloth enough.";
    else if (gain < 0) why = m.level != 0 ? "Others weave finer cloth by now. For that much we need newer looms than yours." : "Your cloth is uneven. For that much we need cloth from modern looms.";
    if (!s.plan() && m.jobs * (1 + 0.45 * m.level) < 40) {
      gain -= 30;
      why = "Your mill is half empty. We doubt you can deliver.";
    }
  }
  if (offer == "bricks") {
    const bool can = s.facts.linked(), two = s.facts.ferry2;
    gain += want == "bricks" ? (can ? 36 : two ? 24 : 8) : 3;
    if (want != "bricks") why = "We have bricks enough.";
    else if (!can && gain < 0) why = two ? "Two ferries carry some bricks. For this much you need a bridge." : "Your bricks cross the river on one small ferry. A second ferry would help, a bridge would settle it.";
    if (want == "bricks" && std::count_if(e.deals.begin(), e.deals.end(), [](const Deal &d) { return d.give == "bricks"; }) >= 2) {
      gain -= 40;
      why = "Your kiln already works for others. There is nothing left for us.";
    }
  }
  if (factoryGood(offer)) {
    const bool likes = in(e.likes.at(who), offer);
    double left = canMake(s, offer);
    for (const auto &d : e.deals) if (d.give == offer) left -= d.amount;
    gain += (likes ? 30 : 3) + (likes && priceNow(s, offer) > 1.25 ? 8 : 0);
    if (!likes) why = std::string("We have no use for ") + goodName(offer) + ".";
    else if (left < amountOf(offer)) {
      gain -= 60;
      why = std::string("You do not make enough ") + goodName(offer) + " to supply us.";
    }
  }
}
/** What the next ship of a deal costs */
double shipCost(const Deal &d, double n) { return jsRound(n * d.price * (d.offer == "premium" ? 1.25 : 1)); }
/** Our side of the deal. The factory delivers first. What it lacks comes out of the goods the town has bought. */
double deliver(State &s, const Deal &d) {
  Economy &e = s.eco;
  const std::string &g = d.give;
  const double n = std::min(d.amount, std::max(0.0, e.goods.at(g) - (g == "bricks" ? 20 : 0))), passes = 1 - wall(s, d.who) / 100;
  double &trust = e.trust.at(d.who);
  if (n != 0) {
    const auto own = e.own.find(g);
    const double ours = std::max(0.0, n - (e.goods.at(g) - (own == e.own.end() ? 0 : own->second)));
    use(s, g, n);
    if (ours != 0) {
      own->second -= ours;
      pay(s, "abroad", "state", ours * passes * basePrice(g) * edge(s, g), "Goods sold");
    }
    pay(s, "abroad", g == "bricks" ? "kiln" : makerOf(g), (n - ours) * passes * (g == "cloth" ? 11.5 * e.world : g == "bricks" ? 100 : basePrice(g) * edge(s, g)));
    if (factoryGood(g)) exportDuty(s, makerOf(g), (n - ours) * basePrice(g) * edge(s, g));
  }
  if (n < d.amount * 0.6) {
    trust = std::max(0.0, trust - 3);
    tell(s, "late" + d.who, partnerName(d.who) + " complains: we delivered too little " + goodName(g) + ".", "bad");
  } else trust = std::min(100.0, trust + 0.5);
  return n;
}
} // namespace

const std::array<Partner, 4> &partners() { return PARTNERS; }
std::string wantText(const std::string &who, const std::string &want) {
  if (want == "cloth") return "It wants good cloth and pays well for it.";
  if (want == "bricks") return "It is building and needs bricks.";
  const std::string f = feels(who);
  return f == "tariff" ? "It needs buyers for its cheap cloth." : f == "tarFood" ? "It wants to sell its grain here without high duties." : "It wants to sell its factory goods in your shops.";
}
double promisedFx(const State &s) {
  double t = 0;
  for (const auto &d : s.eco.deals) if (const auto x = s.eco.shut.find(d.who); x == s.eco.shut.end() || x->second == 0) t += jsRound(d.size * d.price * (d.offer == "premium" ? 1.25 : 1));
  return 3000 + t;
}

bool isPartner(const std::string &who) { return partner(who); }
bool isOffer(const std::string &o) { return o == "access30" || o == "access10" || o == "premium" || amountOf(o) != 0; }
bool isLoad(const std::string &g, double size) {
  for (const auto &l : LOADS) if (g == l.good) return std::find(l.sizes.begin(), l.sizes.end(), size) != l.sizes.end();
  return false;
}
std::string feels(const std::string &who) { return partner(who)->feels; }
std::string partnerName(const std::string &who) { return partner(who)->name; }
std::string goodFor(const State &s, const std::string &who, double size) {
  const auto &list = sells(s, who);
  for (const auto &g : list) if (isLoad(g, size)) return g;
  return list.front();
}
Reply judge(const State &s, const std::string &who, double size, const std::string &offer, const std::string &good) {
  const Economy &e = s.eco;
  const bool access = offer.rfind("access", 0) == 0;
  double big = 0;
  for (const auto &l : LOADS) if (good == l.good) for (int i = 0; i < 3; i++) if (l.sizes[i] == size) big = i;
  if (!in(sells(s, who), good)) return {false, -99, std::string("We do not sell ") + goodName(good) + " now.", 0};
  if (s.plan() && access) return {false, -99, "Your shops belong to the state. There is no market to open.", 0};
  if (const auto shut = e.shut.find(who); shut != e.shut.end() && shut->second != 0) return {false, -99, "Our harbour is closed. Come back later.", 0};
  double gain = -8 - big * 9 - (access ? 0 : wall(s, who) * 0.2);
  std::string why;
  weighOffer(s, who, offer, good, gain, why);
  if (e.taken.count(who)) {
    gain -= 13;
    if (gain < 0 && why.empty()) why = "Port Varra already trades with us. You have to offer more than they do.";
  }
  if (offer == "premium") {
    gain += 14;
    if (gain < 0 && why.empty()) why = "Money we have. " + wantText(who, e.wants.at(who));
  }
  const double trust = e.trust.at(who), score = gain + (trust - 50) * 0.4 - (e.deals.size() > 2 ? 4 : 0);
  if (score < 0 && why.empty()) why = trust < 45 ? "We do not trust you enough yet. Start with something smaller." : "We need more than that. " + wantText(who, e.wants.at(who));
  return {score >= 0, score, score >= 0 ? "That helps both of us. We accept." : why, amountOf(offer)};
}

double ships(State &s) {
  Economy &e = s.eco;
  double t = 0;
  for (auto &d : e.deals) {
    if (const auto shut = e.shut.find(d.who); shut != e.shut.end() && shut->second != 0) continue;
    const std::string name = partnerName(d.who), buyer = (d.good == "food" || d.good == "tea") && !s.plan() ? "shop" : "state";
    // Too little foreign money for the whole load: the ship unloads what you can pay for
    const double asks = shipCost(d, d.size), size = e.fx && *e.fx < asks ? std::floor((d.size * std::max(0.0, *e.fx)) / asks) : d.size, cost = shipCost(d, size);
    if (size < d.size && (size < d.size * 0.1 || size < 1)) {
      tell(s, "nofx" + d.who, "A ship from " + name + " left again. It does not take our money, and we have too little of theirs.", "bad");
      continue;
    }
    if (buyer == "state" && e.money.at("state") - cost < LIMIT_DEBT) {
      tell(s, "noship" + d.who, "A ship from " + name + " left again. The town could not pay.", "bad");
      continue;
    }
    if (size < d.size) tell(s, "partfx" + d.who, "A ship from " + name + " unloaded only " + whole(size) + " of " + whole(d.size) + ". We have too little foreign money for the rest.", "bad");
    make(s, d.good, size);
    if (buyer == "state") pay(s, buyer, "abroad", cost, "Imports for the yard");
    else pay(s, buyer, "abroad", std::min(e.money.at("shop"), cost));
    t += size;
    if (!d.give.empty()) t += deliver(s, d);
    else e.trust.at(d.who) = std::min(100.0, e.trust.at(d.who) + 0.5);
    d.left--;
    d.ship = s.week;
    if (d.left <= 0) {
      e.depend.at(d.who) = std::min(4.0, e.depend.at(d.who) + 1);
      say(s, "The deal with " + name + " has ended. It knows you need its " + goodName(d.good) + ", so the next one will cost more.");
    }
  }
  e.deals.erase(std::remove_if(e.deals.begin(), e.deals.end(), [](const Deal &d) { return !(d.left > 0); }), e.deals.end());
  if (std::none_of(e.deals.begin(), e.deals.end(), [](const Deal &d) { return d.cap && feels(d.who) == "tariff"; })) e.promised.reset();
  return t;
}
} // namespace commcap
