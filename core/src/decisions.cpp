#include "decisions.hpp"
#include "bank.hpp"
#include "country.hpp"
#include "deals.hpp"
#include "firms.hpp"
#include "goods.hpp"
#include "ledger.hpp"
#include "loans.hpp"
#include "planning.hpp"
#include "politics.hpp"
#include "prices.hpp"
#include "profile.hpp"
#include "questions.hpp"
#include "works.hpp"
#include <algorithm>
#include <cctype>

namespace commcap {
namespace {
using No = std::optional<std::string>; // why it did not work
constexpr double DOCTORS = 2500;
/** How many finished goods of a kind the warehouse of the town holds */
double shelf(const std::string &g) { const Good *x = findGood(g); return x ? x->store : 0; }
std::string word(const Json &a, const char *k) { return a.word(k); }
std::optional<double> number(const Json &a, const char *k) { return a.whole(k); }
bool truth(const Json &a, const char *k) { return a.truth(k); }
double &cash(State &s) { return s.eco.money.at("state"); }
Firm *firm(State &s, const std::string &k) { for (auto &f : s.firms) if (f.k == k) return &f; return nullptr; }
bool product(const std::string &g) { return g == "cloth" || shelf(g) != 0; }
std::string lower(std::string t) { t[0] = static_cast<char>(std::tolower(static_cast<unsigned char>(t[0]))); return t; }

No doctors(State &s) {
  Facts &f = s.facts;
  if (const auto no = noDoctors(s)) return no;
  pay(s, "state", "nandi", 1000, "Fever");
  pay(s, "state", "abroad", DOCTORS - 1000, "Fever");
  f.fever = std::max(0.0, f.fever - DOCTOR_WEEKS);
  f.doctors = 8;
  say(s, f.fever != 0 ? "The doctors have arrived, and fewer people fall ill." : "The doctors have arrived, and the fever is over.", "good", "nandi");
  return {};
}
No pace(State &s, const std::string &v) {
  const int quiet = v == "calm" ? 26 : v == "normal" ? 16 : v == "stormy" ? 5 : 0;
  if (!quiet) return "Unknown level.";
  s.pace = v;
  s.nextAsk = std::max(s.nextAsk, s.week + quiet);
  return {};
}
/** Change your mind while families are still on the way */
No gate(State &s, const std::string &v) {
  if (!s.wave || !s.wave->gate) return "Nobody is on the way now.";
  if (v != "open" && v != "room" && v != "shut") return "Unknown order.";
  if (*s.wave->gate == v) return "This is already your order.";
  if (v == "shut") like(s, {"nandi", "rosa", "jonah"}, -6);
  s.wave->gate = v;
  return {};
}
No build(State &s, const Json &a) {
  const Plan *plan = findPlan(word(a, "plan"));
  const Bid *bid = findBid(word(a, "bid"));
  const std::string d = word(a, "d");
  if (!plan || !bid || (plan->where && districtName(d).empty())) return "Unknown plan.";
  const std::string crew = bid->id;
  if (s.plan() != (crew == "state")) return "This crew does not exist here.";
  if (crew == "own" && !s.eco.dept) return "You have no town building crew. Set one up in the budget.";
  const auto at = site(s, *plan, d);
  if (!at) return block(s, *plan, d);
  if (s.projects.size() >= 4) return "Four sites are open already. The crews cannot take a fifth.";
  const double c = price(s, *plan, *bid, d), quarter = jsRound(c / 400) * 100;
  const Lot *l = s.lot(at->lot);
  Project p;
  p.id = s.seq++;
  p.plan = plan->id;
  p.d = plan->where ? d : l ? l->d : "";
  p.bid = crew;
  p.lot = at->lot;
  p.parts = {quarter, quarter, quarter, c - 3 * quarter};
  p.raw = Json::object();
  p.raw["id"] = p.id;
  p.raw["plan"] = p.plan;
  p.raw["d"] = p.d.empty() ? Json() : Json(p.d);
  p.raw["bid"] = p.bid;
  p.raw["lot"] = p.lot < 0 ? Json(p.plan) : Json(p.lot);
  p.raw["since"] = s.week;
  s.projects.push_back(std::move(p));
  return {};
}
No stop(State &s, const Json &a) {
  const auto id = number(a, "id");
  const auto p = std::find_if(s.projects.begin(), s.projects.end(), [&](const Project &x) { return id && x.id == *id; });
  if (p == s.projects.end()) return "Not found.";
  const std::string d = p->d, name = findPlan(p->plan)->name;
  s.projects.erase(p);
  say(s, "You stopped the work: " + name + ". The money already paid is gone.", "bad");
  swayDistrict(s, d, -3, 0);
  return {};
}
No buy(State &s, const std::string &g, std::optional<double> n) {
  Economy &e = s.eco;
  const double most = g == "cloth" ? 400 : g == "coal" ? 200 : 100, store = shelf(g);
  if (!isOpen(g) || !n || *n < 1 || *n > most) return "Unknown order.";
  if ((g == "tea" || g == "cloth") && !s.plan()) return std::string("The shops bring in foreign ") + goodName(g) + " by themselves.";
  if (s.plan() && store != 0 && !firm(s, makerOf(g))) return std::string("Without a factory of your own, nobody here can sell ") + goodName(g) + " on.";
  if (g == "timber" && s.local) { // what lies in town comes first, at the price in town
    Local &l = *s.local;
    const double here = std::min(std::floor(*n), l.pile), cost = jsRound(here * l.timber), rest = std::floor(*n) - here;
    if (here > 0 && cost > cash(s)) return "The town does not have that much money. A loan could help.";
    if (here < 1 && !l.sea) return "No timber is for sale in town, and no ship comes here.";
    if (here >= 1) {
      pay(s, "state", seller(s), cost, "Timber");
      l.pile -= here, l.sold += here;
      make(s, "timber", here);
      if (rest < 1) return {};
      const auto no = l.sea ? buy(s, g, rest) : No("No ship comes here.");
      if (no) say(s, "You got " + whole(here) + " loads of timber in town. The other " + whole(rest) + " could not be bought: " + *no, "bad");
      return {};
    }
  }
  double coming = 0;
  for (const auto &o : e.orders) if (o.g == g) coming += o.n;
  if (!s.plan() && store != 0 && e.own.at(g) + coming + *n > store) return "Your warehouse holds " + whole(store) + " " + goodName(g) + " at most.";
  const double c = jsRound(openPrice(s, g, *n) * *n);
  if (c > cash(s)) return "The town does not have that much money. A loan could help.";
  if (e.fx && *e.fx < c) return "This needs " + thousands(c) + " in foreign money. Sell something abroad first.";
  const std::string why = "Open market " + (store != 0 ? std::string("goods") : g);
  pay(s, "state", "abroad", c, why.c_str());
  bought(s, g, *n);
  e.orders.push_back({g, static_cast<int>(*n), s.week + 4});
  return {};
}
No resell(State &s, const std::string &g, std::optional<double> n) {
  Economy &e = s.eco;
  const bool store = shelf(g) != 0;
  if ((!store && g != "timber" && g != "machines" && g != "coal") || !n || *n < 1) return "The town cannot sell this.";
  if (s.plan() && store) return "State factories sell their goods themselves.";
  if (s.facts.quarantine) return "The harbour is closed.";
  if (*n > (store ? e.own.at(g) : std::max(0.0, e.goods.at(g) - needed(s, g)))) return store ? "The town does not own that many." : "Your building sites need the rest.";
  const double v = (store ? jsRound(worldPrice(s, g) * (1 - 0.12 * std::min(1.0, *n / shelf(g))) * 0.9) : jsRound(quickPrice(s, g, *n) * 0.4)) * *n;
  use(s, g, *n);
  if (store) e.own.at(g) -= *n;
  sold(s, g, *n);
  pay(s, "abroad", "state", v, "Goods sold");
  return {};
}
No renew(State &s, const std::string &k) {
  Firm *f = firm(s, k);
  if (!f || (f->born && s.week < *f->born + 48)) return "Its machines are still new.";
  const double n = 4 * f->size;
  if (s.eco.goods.at("machines") < n) return "This needs " + whole(n) + " machines in your yard.";
  use(s, "machines", n);
  pay(s, k, "state", std::min(s.eco.money.at(k), n * 400), "Machines sold");
  f->born = s.week - 24;
  if (f->mood) f->mood = std::min(100.0, *f->mood + 6);
  say(s, "The " + lower(findIndustry(k)->name) + " runs on new machines and is ahead of the others again.", "good");
  return {};
}
No sellAll(State &s, const std::string &g) {
  if (!product(g)) return "Unknown product.";
  if (s.facts.quarantine) return "The harbour is closed.";
  const double n = spare(s, g);
  if (n < 1) return "There is nothing to sell now.";
  const double v = jsRound(n * worldPrice(s, g));
  exportSale(s, g, n, true);
  say(s, whole(n) + " " + goodName(g) + " sold abroad for " + thousands(v) + ".", "good");
  return {};
}
No invite(State &s, const std::string &k, const std::string &pull) {
  const Verdict v = courts(s, k, pull);
  if (!v.ok) return v.why;
  const Industry &x = *findIndustry(k);
  const int lot = *plot(s, k);
  pay(s, "abroad", k, 9000);
  pay(s, k, "build", 6000);
  s.eco.workLeft += 160;
  if (pull == "grant") pay(s, "state", k, 8000, "Grants for industry");
  like(s, {"karel"}, 2);
  if (pull != "none") like(s, {"ines", "yara"}, -3);
  if (Firm *own = firm(s, k)) {
    own->grow = 16;
    if (pull == "free") own->free = std::max(own->free, s.week) + 192;
    own->built = s.week;
    say(s, "The " + lower(x.name) + " is adding another hall.", "good");
    return {};
  }
  Firm f;
  f.k = k;
  f.lot = lot;
  f.free = pull == "free" ? s.week + 212 : 0;
  f.born = s.week + 20;
  f.built = s.week + 20;
  f.mood = 55;
  f.glad = f.sour = 0;
  f.raw = Json::object();
  f.raw["k"] = k;
  f.raw["lot"] = lot;
  s.firms.push_back(std::move(f));
  s.lot(lot)->rise = 20;
  say(s, std::string(x.firm) + " is building a " + lower(x.name) + " in " + districtName(s.lot(lot)->d) + ". It opens in five months.", "good");
  return {};
}
No settle(State &s) {
  if (!s.facts.strike) return "Nobody is on strike.";
  const std::string at = s.facts.strike->at;
  s.facts.wage[at] += 6;
  s.facts.strike.reset();
  for (auto &g : s.groups) if (at == profile(g.id).work) sway(s, g, 5);
  say(s, "You settled the strike. The raise is for good.", "good");
  return {};
}
No policy(State &s, const Json &a) {
  struct Limit { const char *k; double from, to; };
  static const Limit LIMITS[] = {{"tax", 10, 34}, {"tariff", 0, 100}, {"upkeep", 0, 130}, {"dole", 0, 80}, {"pension", 50, 150}, {"bread", 0, 50}, {"duty", 0, 30}, {"wealth", 0, 50}, {"reserve", 10, 60}, {"primary", 0, 150}, {"trades", 0, 150}, {"university", 0, 150}, {"tarFood", 0, 60}, {"tarGoods", 0, 60}, {"coal", 0, 12}, {"first", 0, 2}, {"patrol", 0, 100}, {"jobs", 0, 40}, {"oldplaces", 0, 60}, {"oldshare", 0, 90}};
  Economy &e = s.eco;
  const std::string k = word(a, "k");
  if (k == "dept") { e.dept = truth(a, "v"); return {}; }
  if (k == "stalls") {
    const bool v = truth(a, "v");
    if (v && !e.stalls) like(s, {"ines"}, -4);
    e.stalls = v;
    return {};
  }
  const auto v = number(a, "v");
  const auto l = std::find_if(std::begin(LIMITS), std::end(LIMITS), [&](const Limit &x) { return k == x.k; });
  if (l == std::end(LIMITS) || !v) return "Unknown setting.";
  const double now = s.facts.policy[k] = clamp(*v, l->from, l->to);
  if (k != "tariff" && k != "tarFood" && k != "tarGoods") return {};
  for (size_t i = 0; i < e.deals.size();) {
    const Deal &d = e.deals[i];
    if (!d.cap || feels(d.who) != k || !(now > *d.cap)) { i++; continue; }
    const std::string who = d.who;
    double &trust = e.trust.at(who);
    trust = std::max(0.0, trust - 28);
    e.deals.erase(e.deals.begin() + static_cast<long>(i));
    if (k == "tariff") e.promised.reset();
    say(s, "You raised the tariff and broke the deal with " + partnerName(who) + ". They will remember.", "bad");
  }
  return {};
}
No deal(State &s, const Json &a) {
  Economy &e = s.eco;
  const std::string who = word(a, "who"), offer = word(a, "offer");
  if (!isPartner(who) || !isOffer(offer)) return "Unknown offer.";
  if (s.local && !s.local->sea) return "No ship comes here. Sign it in the town with the harbour.";
  const double size = number(a, "size").value_or(-1);
  const std::string good = word(a, "good").empty() ? goodFor(s, who, size) : word(a, "good");
  if (!isLoad(good, size)) return "Unknown offer.";
  for (const auto &d : e.deals) if (d.who == who) return "You already have a deal with " + partnerName(who) + ".";
  const Reply r = judge(s, who, size, offer, good);
  if (!r.ok) return r.why;
  const std::string key = feels(who);
  Deal d;
  d.who = who;
  d.good = good;
  d.offer = offer;
  d.size = size;
  if (offer == "access10") d.cap = 10;
  if (offer == "access30") d.cap = 30;
  if (d.cap) {
    double &now = s.facts.policy[key];
    now = std::min(now, *d.cap);
    if (key == "tariff") e.promised = d.cap;
  }
  d.price = quote(s, who, good);
  if (r.amount != 0) d.give = offer;
  d.amount = r.amount;
  d.left = 24;
  d.raw = Json::object();
  d.raw["who"] = who;
  d.raw["good"] = good;
  d.raw["size"] = size;
  d.raw["offer"] = offer;
  d.raw["price"] = d.price;
  d.raw["give"] = d.give.empty() ? Json() : Json(d.give);
  d.raw["amount"] = d.amount;
  d.raw["cap"] = d.cap ? Json(*d.cap) : Json();
  d.raw["ship"] = Json();
  e.deals.push_back(std::move(d));
  say(s, "Deal with " + partnerName(who) + " signed for two years: " + whole(size) + " " + (size == 1 && good == "machines" ? "machine" : goodName(good)) + " a month.", "good");
  return {};
}
No cancel(State &s, const std::string &who) {
  Economy &e = s.eco;
  const auto d = std::find_if(e.deals.begin(), e.deals.end(), [&](const Deal &x) { return x.who == who; });
  if (d == e.deals.end()) return "No such deal.";
  e.deals.erase(d);
  e.trust.at(who) = std::max(0.0, e.trust.at(who) - 20);
  if (feels(who) == "tariff") e.promised.reset();
  say(s, "You cancelled the deal with " + partnerName(who) + ".", "bad");
  return {};
}
/** The next term begins, under you or under the opponent */
No goOn(State &s) {
  if (s.over.isNull()) return "The term is not over yet.";
  if (s.over.truth("rising")) return "The people have ended your government.";
  if (s.term >= 4) return "The campaign is over.";
  const bool won = s.over.truth("won");
  s.over = Json();
  s.term++;
  s.nextAsk = std::max(s.nextAsk, s.week + 20);
  drawFate(s);
  const double owed = debt(s);
  say(s, owed > 0 ? "A new term begins. The debt of " + thousands(owed) + " is still yours." : "A new term begins.");
  if (handOver(s, won)) say(s, won ? "You are back in office. What you promised is now due." : opponent(s) + " governs now. You lead the opposition.", won ? "good" : "bad");
  return {};
}
No reply(State &s, const Json &a) {
  const std::string id = word(a, "id");
  const auto v = number(a, "v");
  if (!asked(s, id) || !v || *v < 0 || *v >= answers(id)) return "Nobody is asking that now.";
  answer(s, static_cast<int>(*v));
  return {};
}
/** The player may call the town what they like. The page shows the name inside its own text, so signs that mean something there are refused. */
No rename(State &s, std::string v) {
  while (!v.empty() && v.back() == ' ') v.pop_back();
  while (!v.empty() && v.front() == ' ') v.erase(v.begin());
  if (v.empty()) return "A town needs a name.";
  int signs = 0;
  for (const char x : v) {
    const auto c = static_cast<unsigned char>(x);
    if (c < 32 || c == 127 || x == '<' || x == '>' || x == '&' || x == '"' || x == '`') return "Please use letters, numbers, spaces and simple signs only.";
    signs += (c & 0xC0) != 0x80; // letters such as an umlaut take several bytes
  }
  if (signs > 20) return "The name can have 20 letters at most.";
  s.rest["name"] = v;
  return {};
}
No decide(State &s, const Json &a, bool byFoe) {
  const std::string t = word(a, "t");
  if (t == "name") return rename(s, word(a, "v")); // at any time, also in opposition and after a vote
  if (t == "continue") return goOn(s);
  if (!s.over.isNull()) return "The vote is over.";
  if (t != "pace" && !byFoe) if (const Answer x = actFoe(s, {t, word(a, "id"), word(a, "k")}); x.mine) return x.no;
  if (byFoe && s.local && !s.local->seat && (isLaw(a) || t == "borrow" || t == "repay")) return "The government decides this in the other town.";
  if (t == "doctors") return doctors(s);
  if (s.plan()) { if (const auto x = actPlan(s, a)) return *x; }
  else if (const Answer x = actCapital(s, t); x.mine) return x.no;
  if (t == "borrow") return borrow(s, word(a, "who"), number(a, "size").value_or(0));
  if (t == "repay") return repay(s, word(a, "who"));
  if (t == "pace") return pace(s, word(a, "v"));
  if (t == "gate") return gate(s, word(a, "v"));
  if (t == "answer") return reply(s, a);
  if (t == "build") return build(s, a);
  if (t == "stop") return stop(s, a);
  if (t == "send") return orderGoods(s, word(a, "g").empty() ? "food" : word(a, "g"), number(a, "n").value_or(-1));
  if (t == "buy") return buy(s, word(a, "g"), number(a, "n"));
  if (t == "resell") return resell(s, word(a, "g"), number(a, "n"));
  if (t == "renew") return renew(s, word(a, "k"));
  if (t == "export") {
    if (!product(word(a, "g"))) return "Unknown product.";
    if (inland(s) && !s.plan() && word(a, "g") == "cloth" && truth(a, "v")) return "Nobody weaves here. The cloth comes from the port.";
    s.eco.sell[word(a, "g")] = truth(a, "v");
    return {};
  }
  if (t == "sellall") return sellAll(s, word(a, "g"));
  if (t == "invite") return invite(s, word(a, "k"), word(a, "pull"));
  if (t == "settle") return settle(s);
  if (t == "policy") return policy(s, a);
  if (t == "deal") return deal(s, a);
  if (t == "cancel") return cancel(s, word(a, "who"));
  return "Unknown decision.";
}
} // namespace

std::optional<std::string> noDoctors(const State &s) {
  if (s.facts.fever == 0) return "Nobody is ill with fever now.";
  if (s.facts.doctors > 0) return "The doctors are already here, for " + whole(s.facts.doctors) + " more weeks.";
  if (s.eco.money.at("state") < DOCTORS) return "This costs 2,500, and the town does not have it.";
  return {};
}
std::optional<std::string> act(State &s, const Json &a, bool byFoe) {
  auto no = decide(s, a, byFoe);
  if (!no && !byFoe) follow(s); // a refused decision changes nothing, or a replay would differ. The opponent decides within a week, and the week ends with this
  if (!no && !byFoe) {
    Json entry = Json::array();
    entry.items = {Json(s.week), a};
    s.logged.push_back(std::move(entry));
  }
  return no;
}
} // namespace commcap
