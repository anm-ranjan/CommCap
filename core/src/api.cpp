// The only door into the core: JSON in, JSON out. The browser, the tests and later Unreal use the same calls.
#include "land.hpp"
#include "bank.hpp"
#include "country.hpp"
#include "deals.hpp"
#include "decisions.hpp"
#include "firms.hpp"
#include "learning.hpp"
#include "loans.hpp"
#include "needs.hpp"
#include "people.hpp"
#include "politics.hpp"
#include "govern.hpp"
#include "prices.hpp"
#include "places.hpp"
#include "remedies.hpp"
#include "wants.hpp"
#include "week.hpp"
#include "works.hpp"

namespace commcap {
static const Household &houseOf(const State &s, int id) {
  if (s.houses) for (const auto &h : s.houses->list) if (h.id == id) return h;
  throw std::runtime_error("unknown household: " + std::to_string(id));
}
Json factsOf(State &s) {
  Json r = Json::array();
  for (const auto &f : debateFacts(s)) {
    Json x = Json::object();
    x["t"] = f.t; x["w"] = f.w;
    if (f.from) x["from"] = *f.from, x["to"] = *f.to;
    r.items.push_back(std::move(x));
  }
  return r;
}
Json failuresOf(State &s) {
  Json r = Json::array();
  for (const auto &f : failures(s)) {
    Json x = Json::object();
    x["id"] = f.id; x["k"] = NEED_NAMES[f.k]; x["was"] = f.was; x["now"] = f.now; x["vow"] = f.vow; x["w"] = f.w;
    r.items.push_back(std::move(x));
  }
  return r;
}
/** Everything about the whole town that the screens ask for. One call, because reading and writing the state takes most of the time. */
Json look(State &s) {
  Json r = Json::object(), all = Json::array(), share = Json::object(), want = Json::object();
  for (const auto &x : allNeeds(s)) all.items.push_back(x.write());
  for (const auto &g : s.groups) share[g.id] = commcap::share(s, g);
  const Wishes w = wanting(s);
  for (int k = 0; k < WANTS; k++) want[LADDER[k].name] = w[k];
  r["needs"] = std::move(all), r["share"] = std::move(share), r["wanting"] = std::move(want);
  r["votes"] = votes(s), r["streets"] = streets(s), r["gini"] = gini(s);
  r["facts"] = factsOf(s), r["failures"] = failuresOf(s);
  const auto no = noRecall(s);
  r["noRecall"] = no ? Json(*no) : Json();
  if (s.stores) r["carts"] = carts(s), r["strain"] = cartStrain(s);
  return r;
}
/** One short line for each household, in their order: what it lacks most and why, the minutes to work, and its shop */
Json familyLines(State &s) {
  Json r = Json::array();
  const auto felt = eachNeeds(s);
  for (size_t i = 0; i < felt.size(); i++) {
    const Household &h = s.houses->list[i];
    const auto bad = worst(felt[i]);
    const auto way = commute(s, h);
    Json x = Json::object();
    x["id"] = h.id;
    if (!bad.empty()) x["k"] = NEED_NAMES[bad[0]], x["why"] = felt[i].list[bad[0]].parts[0].why, x["pain"] = felt[i].list[bad[0]].pain;
    if (way) x["way"] = *way;
    if (s.stores) x["shop"] = shopOf(s, h);
    r.items.push_back(std::move(x));
  }
  return r;
}
/** One call on one state */
static Json call(State &s, const Json &c) {
  const std::string &fn = c.at("fn").text();
  Json r;
  if (fn == "arrive" || fn == "leave") {
    Group &g = s.groups.at(c.at("group").integer());
    fn == "arrive" ? arrive(s, g, c.at("k").integer()) : leave(s, g, c.at("k").integer());
  } else if (fn == "learning") learning(s);
  else if (fn == "birthdays") birthdays(s);
  else if (fn == "bills") {
    const Bills b = bills(s);
    r["primary"] = b.primary; r["trades"] = b.trades; r["university"] = b.university;
  } else if (fn == "needs") {
    r = Json::array();
    if (const Json *h = c.find("house")) r = needs(s, houseOf(s, h->integer())).write();
    else for (const auto &x : allNeeds(s)) r.items.push_back(x.write());
  } else if (fn == "measure") measure(s);
  else if (fn == "gini") r = gini(s);
  else if (fn == "driving") r = driving(s);
  else if (fn == "politics") politics(s);
  else if (fn == "votes") r = votes(s);
  else if (fn == "noRecall") { if (const auto no = noRecall(s)) r = *no; }
  else if (fn == "handOver") r = handOver(s, c.at("won").flag);
  else if (fn == "facts") r = factsOf(s);
  else if (fn == "failures") r = failuresOf(s);
  else if (fn == "look") r = look(s);
  else if (fn == "families") r = familyLines(s);
  else if (fn == "do") { if (const auto no = act(s, c.at("a"), c.at("foe").flag)) r = *no; }
  else if (fn == "step") step(s);
  else if (fn == "split") split(s);
  else if (fn == "ways") { // the way to work of every household, and the plain way between two lots
    r = Json::array();
    if (const Json *a = c.find("from")) { const Way w = wayBetween(*s.map, a->integer(), c.at("to").integer()); r.items = {w.steps, w.main, w.water, minutes(s, a->integer(), c.at("to").integer())}; }
    else for (const auto &h : s.houses->list) { const auto m = commute(s, h); r.items.push_back(m ? Json(*m) : Json()); }
  } else if (fn == "stores") { // the carts, and where every household shops
    r["carts"] = carts(s), r["strain"] = cartStrain(s), r["shops"] = Json::array();
    for (const auto &h : s.houses->list) r["shops"].items.push_back(shopOf(s, h));
  } else if (fn == "mismatches") r = Json::list(mismatches(s));
  else if (fn == "govern") govern(s);
  else if (fn == "remedies") {
    r = Json::array();
    const Json *h = c.find("house");
    for (const auto &x : h ? remedies(s, houseOf(s, h->integer()), c.word("only")) : remedies(s, s.groups.at(c.at("group").integer()), c.word("only"))) r.items.push_back(x.write());
  } else if (fn == "preview") r = previewGain(s, s.groups.at(c.at("group").integer()), *findPlan(c.at("plan").text()), c.at("d").text());
  else if (fn == "lifts") r = Json::list(lifts(s, *findPlan(c.at("plan").text()), c.word("d")));
  else if (fn == "dealHelp") r = dealHelp(s, c.at("g").text(), c.at("amount").number());
  else if (fn == "works") works(s);
  else if (fn == "accidents") accidents(s, c.at("keep").number());
  else if (fn == "industry") r = industry(s);
  else if (fn == "millConfidence") millConfidence(s);
  else if (fn == "ships") r = ships(s);
  else if (fn == "land") {
    const std::string d = c.at("d").text();
    r["left"] = landLeft(s, d), r["open"] = landOpen(s, d);
    if (landOpen(s, d)) if (const auto why = landWaits(s, d)) r["why"] = *why;
  }
  else if (fn == "block") {
    const Plan &p = *findPlan(c.at("plan").text());
    if (const auto no = block(s, p, c.at("d").text())) r = *no;
  } else if (fn == "judge") {
    const Reply x = judge(s, c.at("who").text(), c.at("size").number(), c.at("offer").text(), c.at("good").text());
    r["ok"] = x.ok; r["score"] = x.score; r["why"] = x.why; r["amount"] = x.amount;
  } else if (fn == "courts") {
    const Verdict x = courts(s, c.at("k").text(), c.at("pull").text());
    r["ok"] = x.ok; r["why"] = x.why;
    if (x.score) r["score"] = *x.score;
  } else if (fn == "services") services(s);
  else if (fn == "bank") bank(s);
  else if (fn == "bigFirms") bigFirms(s);
  else if (fn == "bankrun") answerBankRun(s, c.at("v").integer());
  else if (fn == "gift") answerGift(s, c.at("v").integer());
  else if (fn == "court") {
    const Answer x = actCapital(s, c.at("t").text());
    if (!x.mine) r = "not mine";
    else if (x.no) r = *x.no;
  } else if (fn == "risk") r = risk(s);
  else if (fn == "loans") loans(s);
  else if (fn == "terms") r = terms(s);
  else if (fn == "debt") r = debt(s);
  else if (fn == "mayBorrow") { if (const auto no = mayBorrow(s, c.at("who").text(), c.at("size").number())) r = *no; }
  else if (fn == "worldPrices") worldPrices(s);
  else if (fn == "worldPrice") r = worldPrice(s, c.at("g").text());
  else if (fn == "openPrice") r = openPrice(s, c.at("g").text(), c.at("n").number());
  else if (fn == "exportSale") r = exportSale(s, c.at("g").text(), c.at("n").number());
  else if (fn == "market") market(s);
  else if (fn == "quote") r = quote(s, c.at("who").text(), c.at("g").text());
  else if (fn == "develop") develop(s);
  else if (fn == "homeMarket") r = homeMarket(s);
  else if (fn == "sellHome") r = sellHome(s, c.at("g").text(), c.at("cash").number());
  else if (fn == "act") {
    const Json &a = c.at("a"), *id = a.find("id"), *k = a.find("k");
    const Answer x = actFoe(s, {a.at("t").text(), id ? id->text() : "", k ? k->text() : ""});
    if (!x.mine) r = "not mine";
    else if (x.no) r = *x.no;
  } else throw std::runtime_error("unknown call: " + fn);
  return r;
}
/** Runs a list of calls, one after the other, on one state */
static Json run(const Json &request) {
  State s = State::read(request.at("state"));
  Json results = Json::array();
  for (const auto &c : request.at("calls").items) results.items.push_back(call(s, c));
  Json out = Json::object();
  out["state"] = s.write();
  out["results"] = std::move(results);
  return out;
}
/** The same for a country. "week" and "do" concern both towns. Everything else is asked in one of them, which holds the treasury meanwhile. */
static Json country(const Json &request) {
  Country c = Country::read(request.at("country"));
  Json results = Json::array();
  for (const auto &x : request.at("calls").items) {
    const std::string &fn = x.at("fn").text();
    const Json *at = x.find("town");
    const int town = at ? at->integer() : 0;
    if (town != 0 && town != 1) throw std::runtime_error("unknown town");
    Json r;
    if (fn == "week") for (int i = x.find("n") ? x.at("n").integer() : 1; i > 0; i--) week(c);
    else if (fn == "do") { if (const auto no = act(c, town, x.at("a"))) r = *no; }
    else if (fn == "country") r = Json::list(mismatches(c));
    else if (fn == "glance") { // what the buttons and the country page show of both towns
      r = Json::array();
      for (int i = 0; i < 2; i++) {
        const State &s = c.town(i);
        const double n = population(s), yours = support(s) / n * 100;
        Json t = Json::object();
        t["here"] = roundInt(s.foe.power ? 100 - yours : yours), t["families"] = n, t["trust"] = roundInt(approval(s));
        int out = 0, none = 0;
        for (const auto &g : s.groups) out += g.out;
        if (s.houses) for (const auto &h : s.houses->list) none += h.home < 0 && !h.with;
        t["out"] = out, t["homeless"] = none, t["cloth"] = s.facts.priceCloth, t["food"] = s.facts.priceFood, t["timber"] = s.local->timber;
        r.items.push_back(std::move(t));
      }
    }
    else holding(c, town, [&](State &s) { r = call(s, x); });
    results.items.push_back(std::move(r));
  }
  Json out = Json::object();
  out["country"] = c.write();
  out["results"] = std::move(results);
  return out;
}
} // namespace commcap

/** The answer stays valid until the next call. Errors come back as {"error": "..."}. */
extern "C" const char *commcap_run(const char *request) {
  static std::string answer;
  try {
    const commcap::Json j = commcap::Json::parse(request);
    answer = (j.find("country") ? commcap::country(j) : commcap::run(j)).dump();
  } catch (const std::exception &e) {
    commcap::Json j = commcap::Json::object();
    j["error"] = std::string(e.what());
    answer = j.dump();
  }
  return answer.c_str();
}
