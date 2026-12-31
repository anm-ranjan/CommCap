#include "country.hpp"
#include "decisions.hpp"
#include "govern.hpp"
#include "ledger.hpp"
#include "planning.hpp"
#include "politics.hpp"
#include "week.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr double ROAD_WEEK = 1500; // what the road costs in each week of work
constexpr int ROAD_WEEKS = 32;
constexpr double ROAD_SAVED = 60000; // the opponent orders the road only with this much in the treasury
/** The whole treasury moves on. Each town still adds up alone, because the purse 'abroad' stands for everything outside of it. */
void purse(State &from, State &to) {
  double &x = from.eco.money.at("state");
  to.eco.money.at("state") += x, to.eco.money.at("abroad") -= x;
  from.eco.money.at("abroad") += x, x = 0;
  if (from.eco.fx && to.eco.fx) *to.eco.fx += *from.eco.fx, from.eco.fx = 0;
  to.eco.loans.insert(to.eco.loans.end(), from.eco.loans.begin(), from.eco.loans.end()), from.eco.loans.clear();
}
void laws(const State &from, State &to) {
  for (const auto &[k, v] : from.facts.policy) if (!townSetting(k)) to.facts.policy[k] = v;
  to.eco.dept = from.eco.dept, to.eco.stalls = from.eco.stalls, to.eco.law = from.eco.law;
  to.facts.reforms = from.facts.reforms, to.facts.closed = from.facts.closed;
  if (!from.planned || !to.planned) return;
  to.planned->reformAt = from.planned->reformAt;
  setWages(to);
}
/** Everybody hears how the other town thinks */
void hear(Country &c) {
  const double na = population(c.a), nb = population(c.b), all = (approval(c.a) * na + approval(c.b) * nb) / (na + nb);
  const double road = c.link.building * ROAD_WEEK; // the crews on the road have to be paid, too
  c.a.local->voters = {nb, support(c.b), balance(c.b), committed(c.b) + road}, c.b.local->voters = {na, support(c.a), balance(c.a), committed(c.a) + road};
  c.a.local->nation = c.b.local->nation = all;
}
/** One result for both towns */
void count(Country &c) {
  if (c.a.over.isNull() || c.b.over.isNull()) return;
  const bool rising = c.a.over.truth("rising");
  const int v = rising ? backing(c.a) : votes(c.a);
  for (State *s : {&c.a, &c.b}) for (Json *x : {&s->over, &s->rest["past"].items.back()}) (*x)["votes"] = v, (*x)["won"] = !rising && v >= 50;
}
/** When the government changed in one town, it changes in the other */
void follows(Country &c, const std::array<bool, 2> &was) {
  for (int i = 0; i < 2; i++)
    if (c.town(1 - i).foe.power != was[1 - i] && c.town(i).foe.power == was[i]) holding(c, i, [&](State &s) { change(s, !was[i]); });
}
std::array<bool, 2> powers(const Country &c) { return {c.a.foe.power, c.b.foe.power}; }
} // namespace

bool isLaw(const Json &a) {
  const std::string t = a.word("t");
  return t == "reform" || t == "border" || (t == "policy" && !townSetting(a.word("k")));
}

bool townSetting(const std::string &k) {
  static const char *const OWN[] = {"jobs", "oldplaces", "patrol", "grain", "coal"};
  return std::find(std::begin(OWN), std::end(OWN), k) != std::end(OWN);
}
void holding(Country &c, int i, const std::function<void(State &)> &f) {
  if (c.own || !i) return f(c.town(i));
  purse(c.a, c.b);
  f(c.b);
  purse(c.b, c.a);
}
void week(Country &c) {
  if (!c.a.over.isNull() || !c.b.over.isNull()) return; // the vote is over, and nothing moves until the next term begins
  const auto was = powers(c);
  step(c.a);
  if (!c.own) c.b.eco.prices = c.a.eco.prices, laws(c.a, c.b); // the world has one price for everybody
  if (!c.own) shareDeal(c.link, c.a, c.b);
  holding(c, 1, [](State &s) { step(s); });
  if (!c.own) {
    laws(c.b, c.a);
    mayorsWeek(c);
    laws(c.b, c.a); // an answer can change a law there, too
    follows(c, was);
    const double n = population(c.a), all = n + population(c.b); // the party listens to both towns
    c.a.party = c.b.party = (c.a.party * n + c.b.party * (all - n)) / all;
    c.a.foe.inner = c.b.foe.inner = (c.a.foe.inner * n + c.b.foe.inner * (all - n)) / all;
  }
  link(c.link, c.a, c.b);
  if (!c.own && c.a.foe.power && !c.a.plan() && !c.link.road && !c.link.building && c.a.eco.money.at("state") > ROAD_SAVED) {
    c.link.building = ROAD_WEEKS;
    for (State *s : {&c.a, &c.b}) say(*s, opponent(*s) + " has ordered a road between the two towns. The work takes eight months.");
  }
  if (c.link.building && c.a.eco.money.at("state") > ROAD_WEEK) { // half of the crew comes from each town
    pay(c.a, "state", "build", ROAD_WEEK / 2, "The road between the towns");
    Numbers &here = c.a.eco.money, &there = c.b.eco.money; // not through pay(): nothing of this is foreign money
    here.at("state") -= ROAD_WEEK / 2, here.at("abroad") += ROAD_WEEK / 2, there.at("abroad") -= ROAD_WEEK / 2, there.at("build") += ROAD_WEEK / 2;
    if (!--c.link.building) {
      c.link.road = c.a.week, c.link.before = glance(c);
      for (State *s : {&c.a, &c.b}) say(*s, "The road to the other town is open. Goods and people can move now, in both directions.", "good");
    }
  }
  if (!c.own) hear(c), count(c);
  if (!c.link.before.isNull() && c.link.after.isNull() && c.a.week >= c.link.road + YEAR) {
    c.link.after = glance(c);
    for (State *s : {&c.a, &c.b}) say(*s, "The road has been open for a year. The page about the country compares both towns, then and now.");
  }
}
Json glance(Country &c) {
  Json r = Json::array();
  for (int i = 0; i < 2; i++) {
    const State &s = c.town(i);
    const double n = population(s), yours = support(s) / n * 100;
    Json t = Json::object();
    t["here"] = roundInt(s.foe.power ? 100 - yours : yours), t["families"] = n, t["trust"] = roundInt(approval(s));
    int out = 0, none = 0;
    for (const auto &g : s.groups) out += g.out;
    double rent = 0, homes = 0;
    if (s.houses) for (const auto &h : s.houses->list) {
      none += h.home < 0 && !h.with;
      if (h.home >= 0 && !s.plan()) rent += s.facts.rent.at(s.lot(h.home)->d), homes++;
    }
    t["out"] = out, t["homeless"] = none, t["cloth"] = s.facts.priceCloth, t["food"] = s.facts.priceFood, t["timber"] = s.local->timber;
    if (homes > 0) t["rent"] = rent / homes;
    if (s.plan()) t["queueFood"] = roundInt(s.facts.queueFood * 100), t["queueCloth"] = roundInt(s.facts.queueCloth * 100);
    t["left"] = c.link.left[i];
    r.items.push_back(std::move(t));
  }
  return r;
}
std::optional<std::string> act(Country &c, int i, const Json &a) {
  const std::string t = a.word("t");
  std::optional<std::string> no;
  const auto was = powers(c);
  if (t == "mayor") {
    if (c.own) return "Each town governs itself here.";
    if ((no = actMayor(c, i, a))) return no;
  } else if (t == "road") {
    if (const Answer x = actFoe(c.a, {t, "", ""}); x.mine) return x.no;
    if (!c.a.over.isNull()) return "The vote is over.";
    if (c.link.road) return "The road already stands.";
    if (c.link.building) return "The crews are already at work on it.";
    if (c.a.eco.money.at("state") < 2 * ROAD_WEEK) return "The treasury is too low to begin. The road takes " + whole(ROAD_WEEK) + " a week.";
    c.link.building = ROAD_WEEKS;
  } else if (t == "continue") {
    if (c.a.over.isNull() || c.b.over.isNull()) return "The term is not over yet.";
    const bool again = c.a.over.truth("won") && !was[0];
    if (!(no = act(c.a, a))) holding(c, 1, [&](State &s) { no = act(s, a); });
    if (!c.own) laws(c.a, c.b);
    if (!no && again) reelected(c);
  } else if (!c.own && isLaw(a)) { // people in both towns have a view on it
    if (!(no = act(c.town(i), a))) no = act(c.town(1 - i), a);
    laws(c.town(i), c.town(1 - i));
  } else {
    if (!c.own && (t == "borrow" || t == "repay")) i = 0; // lenders deal with the country
    holding(c, i, [&](State &s) { no = act(s, a); });
    if (!c.own && !no) {
      follows(c, was);
      laws(c.town(i), c.town(1 - i)); // a deal can lower a tariff
      if (t == "print") { // new money spreads over the whole country
        const double n = a.at("n").number(), there = n * population(c.town(1 - i)) / (population(c.a) + population(c.b));
        c.town(i).planned->printed -= there, c.town(1 - i).planned->printed += there;
      }
    }
  }
  if (no) return no;
  if (!c.own) shareDeal(c.link, c.a, c.b);
  if (t != "mayor") respect(c, i, a);
  if (!c.own) c.town(1 - i).party = c.town(i).party, c.town(1 - i).foe.inner = c.town(i).foe.inner, hear(c);
  Json entry = Json::array();
  entry.items = {Json(c.a.week), Json(i), a};
  c.log.push_back(std::move(entry));
  return {};
}
std::vector<std::string> mismatches(const Country &c) {
  std::vector<std::string> out;
  if (c.own) return out;
  if (c.b.eco.money.at("state") != 0 || c.b.eco.fx.value_or(0) != 0) out.push_back("the treasury is not in the seat");
  if (!c.b.eco.loans.empty()) out.push_back("a loan outside of the seat");
  for (const auto &[k, v] : c.a.facts.policy) if (!townSetting(k) && c.b.facts.rule(k.c_str()) != v) out.push_back("two laws about " + k);
  if (c.a.facts.closed != c.b.facts.closed || c.a.facts.reforms != c.b.facts.reforms || c.a.eco.dept != c.b.eco.dept || c.a.eco.stalls != c.b.eco.stalls || c.a.eco.law != c.b.eco.law) out.push_back("two laws");
  if (c.a.foe.power != c.b.foe.power || c.a.foe.k != c.b.foe.k) out.push_back("two governments");
  if (c.a.party != c.b.party || votes(c.a) != votes(c.b) || c.a.over.isNull() != c.b.over.isNull() || c.a.over2 != c.b.over2) out.push_back("two votes");
  if (c.a.week != c.b.week) out.push_back("two calendars");
  return out;
}
Country Country::read(const Json &j) {
  const auto &towns = j.at("towns").items;
  if (towns.size() != 2) throw std::runtime_error("a country has two towns");
  Country c{State::read(towns[0]), State::read(towns[1]), Link::read(j.at("link")), j.truth("own"), {}, {}};
  if (const Json *l = j.find("log")) c.log = l->items;
  if (c.own) return c;
  for (int i = 0; i < 2; i++) {
    State &s = c.town(i);
    if (!s.local) {
      s.local = Local{};
      if (i) s.local->sea = false, s.local->fields = 1.6, s.local->timber = 45, stack(s, 60);
      else if (s.plan()) s.local->sendCloth = 250; // the state has always sent some
    }
    s.local->seat = !i;
  }
  if (c.log.empty() && !c.a.week) purse(c.b, c.a), laws(c.a, c.b), c.b.foe.k = c.a.foe.k, c.b.party = c.a.party, hear(c); // a new country: both towns put their money together
  if (const Json *m = j.find("mayors")) c.mayors = Mayors::read(*m);
  else {
    c.mayors.rng = c.link.rng * 31 + 7;
    for (int i = 0; i < 2; i++) applicants(c, i);
  }
  return c;
}
Json Country::write() const {
  Json j = Json::object();
  j["towns"] = Json::array();
  j["towns"].items = {a.write(), b.write()};
  j["link"] = link.write();
  if (own) j["own"] = true;
  else j["mayors"] = mayors.write();
  j["log"] = Json::array();
  j["log"].items = log;
  return j;
}
} // namespace commcap
