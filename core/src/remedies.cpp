#include "remedies.hpp"
#include "allot.hpp"
#include "land.hpp"
#include "kin.hpp"
#include "electric.hpp"
#include "bank.hpp"
#include "decisions.hpp"
#include "learning.hpp"
#include "needs.hpp"
#include "planning.hpp"
#include "prices.hpp"
#include "ledger.hpp"
#include "places.hpp"
#include "deals.hpp"
#include <algorithm>
#include <map>
#include <functional>

namespace commcap {
namespace {
using Change = std::function<void(State &)>;
using Go = std::vector<std::string>;
struct Slow { // how a remedy that needs time is marked
  bool later = false;
  std::string note;
  Slow() = default;
  Slow(bool v) : later(v) {}
  Slow(const char *v) : note(v) {}
};
bool starts(const std::string &t, const char *with) { return t.rfind(with, 0) == 0; }
bool ends(const std::string &t, const std::string &with) { return t.size() >= with.size() && t.compare(t.size() - with.size(), with.size(), with) == 0; }

/** A copy for trying things out, without the texts and the history. Copying those would take most of the time. The households stay, because their needs are asked. */
State bare(State &s) {
  Json rest = std::move(s.rest);
  std::vector<News> news = std::move(s.news);
  std::vector<Json> logged = std::move(s.logged);
  s.rest = Json(), s.news.clear(), s.logged.clear();
  State t = s;
  s.rest = std::move(rest), s.news = std::move(news), s.logged = std::move(logged);
  for (auto &g : t.groups) g.rest = Json();
  for (auto &l : t.lots) l.raw = Json();
  for (auto &f : t.firms) f.raw = Json();
  for (auto &p : t.projects) p.raw = Json();
  for (auto &d : t.eco.deals) d.raw = Json();
  t.eco.loans.clear();
  return t;
}
Change preview(const Plan &plan, const std::string &d) {
  return [&plan, d](State &t) {
    t.projects.erase(std::remove_if(t.projects.begin(), t.projects.end(), [&](const Project &p) { return p.plan == plan.id; }), t.projects.end());
    const auto at = site(t, plan, d);
    finished(t, plan, d, at ? at->lot : -1);
    if (std::string(plan.id) == "flats") t.facts.rent[d] = std::max(8.0, t.facts.rent[d] - 3);
    findHomes(t);
  };
}
Change preview(const char *plan, const std::string &d = "") { return preview(*findPlan(plan), d); }
/** Sets one policy in the trial town */
Change rule(const char *k, double v) { return [k, v](State &t) { t.facts.policy[k] = v; }; }
/** Shorter queues at every shop. What waits for carts goes on waiting. */
void calm(State &t, const char *good, double x) {
  if (t.stores) for (auto &q : t.stores->list) if (const auto i = q.shelves.find(good); i != q.shelves.end()) i->second.lack = i->second.late + (i->second.lack - i->second.late) * x;
}
/** Everybody of a trade finds work again */
void employ(State &t, const std::string &id) {
  t.group(id).out = 0;
  if (t.houses) for (auto &h : t.houses->list) if (h.group == id && h.job == Job::Idle) h.job = Job::Own;
}
void openBridge(State &t) { t.facts.open = true, t.facts.bridgeShut = 0; }
void repairAll(State &t) { t.facts.roads = 90, t.facts.roadShut = 0, t.facts.bridgeShut = 0; }
bool dealFor(const State &s, const std::string &good) { return (good == "food" && s.local && s.local->deal > 0) || std::any_of(s.eco.deals.begin(), s.eco.deals.end(), [&](const Deal &d) { return d.good == good; }); }
bool firmHere(const State &s, const char *k) { return std::any_of(s.firms.begin(), s.firms.end(), [&](const Firm &f) { return f.k == k; }); }
std::vector<std::string> sellers(const State &s, const std::string &good) {
  std::vector<std::string> out;
  for (const auto &x : s.eco.sells) if (std::find(x.second.begin(), x.second.end(), good) != x.second.end()) out.push_back(x.first);
  return out;
}

/** Where most households of a group live. Its first home when nobody is counted singly. */
std::string mostly(const State &s, const Profile &p) {
  std::map<std::string, int> n;
  if (s.houses) for (const auto &h : s.houses->list) if (h.kind == &p) n[district(s, h)]++;
  std::string best = p.home;
  for (const auto &x : n) if (x.second > n[best]) best = x.first;
  return best;
}
class Search {
public:
  Search(State &state, const Group &group, const Household *one = nullptr) : s(state), g(group), p(profile(group.id)), base(one ? district(state, *one) : mostly(state, p)), d(base), f(state.facts), house(one ? one->id : 0), feelings(ask(state, true)), trial(bare(state)) { before = ask(trial).mood; }
  std::vector<Remedy> run(const std::string &only);
  double gain(const Change &change) const {
    State t = trial;
    change(t);
    return ask(t).mood - before;
  }

private:
  State &s;
  const Group &g;
  const Profile &p;
  const std::string base; // where this household or most of the group live
  std::string d;          // the district in question: the one the reason speaks of, or else base
  const Facts &f;
  const int house; // for one household only. 0: for the whole group
  Feelings ask(State &t, bool words = false) const {
    if (!house) return needs(t, t.group(g.id), words);
    for (const auto &h : t.houses->list) if (h.id == house) return needs(t, h, words);
    throw std::runtime_error("unknown household: " + std::to_string(house));
  }
  const Feelings feelings;
  State trial; // nothing has been changed in it yet
  double before;
  std::vector<Remedy> out;

  void add(const std::string &id, const std::string &text, Go go, const Change &change = {}, Slow slow = {}) {
    if (std::any_of(out.begin(), out.end(), [&](const Remedy &r) { return r.id == id; })) return; // only the first of each kind counts
    const double x = change ? gain(change) : 0;
    // a gain too small for a whole point still helps, so it stays on the list
    if (!slow.later && slow.note.empty() && x > 0.1 && x < 0.5) slow = "A small step";
    out.push_back({id, text, std::move(go), jsRound(x), slow.later, slow.note, false, {}});
  }
  /** For a remedy that heals slowly. An entry for another reason that gains nothing at once would hide it and then be dropped itself. */
  void slowly(const std::string &id, const std::string &text, Go go, const Change &change, Slow slow) {
    out.erase(std::remove_if(out.begin(), out.end(), [&](const Remedy &r) { return r.id == id && !(r.gain > 0 || r.later || !r.note.empty()); }), out.end());
    add(id, text, std::move(go), change, std::move(slow));
  }
  /** A setting that is there already is no remedy */
  void set(const std::string &id, const std::string &text, const char *k, double v, Slow slow = {}, Change change = {}) {
    if (f.rule(k) == v) return;
    if (!change) change = s.plan() ? Change([k, v](State &t) { t.facts.policy[k] = v; setWages(t); }) : rule(k, v);
    add(id, text, {"budget", k}, change, slow);
  }
  std::string here(const std::string &what) const { return what + " in " + districtName(d); }
  std::string build() const { return s.plan() ? "Order " : "Fund "; }
  void raisePension(double by) { add("pension", "Raise the pensions", {"budget", "pension"}, rule("pension", std::min(150.0, f.rule("pension") + by))); }
  /** New land in the own district, or else wherever there is some: homes help the whole town */
  void land() {
    for (const std::string &x : {d, std::string("old"), std::string("quarry"), std::string("harbour")}) {
      if (block(s, *findPlan("land"), x)) continue;
      add("land", "Open new land in " + districtName(x) + ", so that the town can build there", {"build", "land", x}, {}, s.plan() ? "Works over years, house by house" : "Works over years, house by house. Rents fall with the distance");
      return;
    }
  }
  /** A tram line to the new land where this household lives or works, or in the own district of a group */
  void tramline() {
    std::vector<std::string> at{d};
    if (house) {
      at.clear();
      for (const auto &h : s.houses->list) if (h.id == house) for (const int lot : {homeLot(s, h), h.at}) if (lot >= 0 && s.lot(lot)->land) at.push_back(s.lot(lot)->d);
    }
    for (const auto &x : at) if (!block(s, *findPlan("tramline"), x)) return add("tramline", build() + "a tram line to the new land in " + districtName(x), {"build", "tramline", x}, preview("tramline", x));
  }
  void lessTax() {
    if (p.is("pension") && f.rule("pension") < 150) raisePension(30);
    if (f.rule("tax") > 10) add("tax", "Lower the income tax, so more is left", {"budget", "tax"}, rule("tax", std::max(10.0, f.rule("tax") - 4)));
  }
  void fever(bool plan) {
    add("ward", plan ? "Set up a fever ward in the festival hall" : "Set up a fever ward in the festival hall, ready within weeks", {"build", "ward"}, [](State &t) {
      preview("ward")(t);
      t.facts.fever = jsRound(t.facts.fever / 2);
    }, "Halves the fever");
    add("doctors", "Bring in doctors from abroad for 2,500, and end the fever sooner", {"act", "doctors"}, [](State &t) { t.facts.fever = std::max(0.0, t.facts.fever - DOCTOR_WEEKS); }, "Works at once");
    add("clinic", here(build() + "a clinic"), {"build", "clinic", d}, preview("clinic", d));
  }
  void clinicOrSchool(const std::string &why) {
    const bool clinic = starts(why, "noclinic");
    const char *k = clinic ? "clinic" : "school";
    add(k, here(build() + (clinic ? "a clinic" : "a primary school")), {"build", k, d}, preview(k, d));
    if (ends(why, "far") && !f.open) add("bridge", s.plan() ? "Order the bridge" : "Fund the bridge, so the other bank is close", {"build", "bridge"}, s.plan() ? preview("bridge") : Change(openBridge));
  }
  void roads(const std::string &why) {
    if (why == "bridgeshut") add("ferry", build() + "a second ferry until the bridge is repaired", {"build", "ferry"}, preview("ferry"));
    else add("roads", "Resurface the roads", {"build", "roads"}, preview("roads"));
    if (f.rule("upkeep") < 130) add("upkeep", "Spend more on upkeep", {"budget", "upkeep"}, repairAll);
  }
  void school(const std::string &why);
  void capital(const std::string &why);
  void idle();
  void market(const std::string &why);
  void planned(const std::string &why);
  void wish(const Reason &);
  void shared(int need, const Reason &);
  void way(const std::string &why, const Reason &);
  void shop(const Reason &);
  void stand(const Reason &);
  void centre();
  void townJobs();
  void moreRooms(bool homeless);
};

/** Schooling, on both sides */
void Search::school(const std::string &why) {
  if (why == "nodegree") return add("university", "Pay for university places abroad", {"budget", "university"}, rule("university", std::max(f.rule("university"), 60.0)), "Gives families hope at once");
  if (f.rule("primary") < 150) add("primary", "Spend more on primary schools", {"budget", "primary"}, rule("primary", std::min(150.0, f.rule("primary") + 40)), "Classes get smaller at once");
  if (why == "untaught" && seats(s) < 1) add("school", here(build() + "a primary school"), {"build", "school", d}, preview("school", d));
}
/** Banks, big firms and dear land */
void Search::capital(const std::string &why) {
  const Economy &e = s.eco;
  const auto stalls = [&] { if (!e.stalls) add("stalls", "Let small businesses use the squares", {"budget", "rules"}, {}, true); };
  if (why == "bigshop") {
    if (!e.law) add("law", "Pass a competition law", {"budget", "rules"}, {}, true);
    else if (s.week >= e.law && !e.suit && s.week - e.sued >= 48) add("sue", "Take Belmonte Stores to court", {"budget", "rules"}, [](State &t) { t.eco.mono *= 0.4; });
    stalls();
    if (f.rule("tariff") > 20) add("tariffdown", "Lower the cloth tariff, so ships compete with the big stores", {"budget", "tariff"}, {}, true);
  } else if (why == "bust") {
    add("reserve", "Let the bank lend more easily again", {"budget", "reserve"}, {}, true);
    stalls();
  } else if (why == "land") add("reserve", "Make the bank keep more money back, so land stops climbing", {"budget", "reserve"}, [](State &t) { t.eco.bank->land = std::min(t.eco.bank->land, 1.15); });
  else if (why == "squeeze") add("reserve", "Give the bank more time: ask it to keep back less", {"budget", "reserve"}, [](State &t) { t.facts.policy["reserve"] = jsRound(t.eco.bank->held / 10) * 10; });
  else if (why == "tight") add("reserve", "Let the bank lend more easily", {"budget", "reserve"}, [](State &t) { t.eco.bank->held = 30; }, true);
  else if (why == "suit") add("drop", "Drop the case. You can sue again in a year", {"budget", "rules"}, [](State &t) { t.eco.suit.reset(); });
}
/** People without work, on the capitalist side */
void Search::idle() {
  const std::string id = g.id;
  if (p.is("kiln")) add("bridge", "Fund the bridge, so the bricks can leave the hill", {"build", "bridge"}, [id](State &t) { openBridge(t), employ(t, id); });
  if (remote(s)) add("road", "Fund the road to the other town, so more can be sold there", {"act", "road"}, {}, true);
  if (p.is("mill") && inland(s)) {
    if (s.mill.level < 3) add("looms", "Fund new saws, so timber costs less to cut", {"build", "looms"}, {}, true);
  } else if (p.is("mill")) {
    if (f.rule("tariff") < 60) add("tariff", "Raise the cloth tariff again", {"budget", "tariff"}, {}, true);
    if (s.mill.level < 3) add("looms", "Fund new looms, so the mill can compete", {"build", "looms"}, {}, true);
  }
  if (p.is("build")) add("anything", "Give building work to a local crew", {"build"}, [id](State &t) { employ(t, id); });
  if (p.is("port") && !inland(s)) add("deal", "Sign a trade deal, so more ships come", {"trade"}, {}, true);
  if (std::any_of(s.firms.begin(), s.firms.end(), [](const Firm &x) { return x.mood && *x.mood < 48; })) add("orders", "Sign a trade deal for factory goods, so the firms dare to hire", {"trade"}, {}, true);
  if (!p.is("build")) {
    add("industry", "Invite a new industry that hires them", {"build", "industry"}, {}, true);
    if (!count(s, "vocational")) add("vocational", "Fund a vocational school, so people can change trades", {"build", "vocational"}, {}, true);
  }
  add("dole", "Raise jobless pay", {"budget", "dole"}, rule("dole", 80));
  if (s.houses) townJobs();
}
/** Every reason of the capitalist side */
void Search::market(const std::string &why) {
  capital(why);
  if (why == "crowded" || why == "rent") {
    add("flats", here("Fund flats"), {"build", "flats", d}, preview("flats", d), true);
    land();
    if (why == "rent") lessTax();
  } else if (why == "pension") raisePension(30);
  else if (why == "idle") idle();
  else if (why == "broke") {
    add("taxup", "Raise the tax or stop a project, until the town can pay again", {"budget", "tax"}, [](State &t) {
      t.facts.broke = false, t.facts.part = 1;
      t.facts.policy["tax"] = std::min(34.0, t.facts.rule("tax") + 4);
    });
    add("loan", "Borrow, and give the town time to breathe", {"budget", "loan"}, [](State &t) { t.facts.broke = false, t.facts.part = 1; });
  } else if (why == "strike") add("settle", "Settle the strike: give them the raise", {"act", "settle"}, [](State &t) { t.facts.strike.reset(); });
  else if (why == "crowdedclass" || why == "untaught" || why == "nodegree") school(why);
  else if (why == "fever") fever(false);
  else if (why == "profit") {
    if (remote(s)) add("road", "Fund the road to the other town, so the sawmill can sell more", {"act", "road"}, {}, true);
    if (s.mill.level < 6) add("looms", inland(s) ? "Fund new saws, so timber costs less to cut" : "Fund new looms, so the mill can compete", {"build", "looms"}, {}, true);
    if (!inland(s) && f.rule("tariff") < 60) add("tariff", "Raise the cloth tariff again", {"budget", "tariff"}, {}, true);
    if (!inland(s)) add("clothdeal", "Sell cloth abroad", {"trade"}, {}, true);
  } else if (why == "dear") add("tarGoods", "Lower the tariff on factory goods", {"budget", "tarGoods"}, rule("tarGoods", 10), true);
  else if (why == "cheapfood") {
    if (f.rule("tarFood") < 40) add("tarFood", "Raise the grain tariff, so farmers earn more", {"budget", "tarFood"}, [](State &t) { t.facts.priceOwnFood = std::min(1.1, t.facts.priceOwnFood + 0.12); });
    add("lessfood", "Buy less grain abroad", {"trade", "umbeya"}, [](State &t) { t.facts.priceOwnFood = 1; });
    lessTax();
  } else if (why == "tax") add("tax", "Lower the income tax", {"budget", "tax"}, rule("tax", std::max(10.0, f.rule("tax") - 4)), true);
  else if (why == "cloth") {
    if (remote(s)) add("road", "Fund the road to the other town, so cloth gets here", {"act", "road"}, [](State &t) { t.facts.priceCloth *= 0.7; }, true);
    if (s.mill.level < 6 && !inland(s)) add("looms", "Fund new looms, so cloth gets cheaper to make", {"build", "looms"}, {}, true);
    if (f.rule("tariff") > 20) add("tariffdown", "Lower the cloth tariff (the mill will feel it)", {"budget", "tariff"}, [](State &t) { t.facts.priceCloth = std::min(t.facts.priceCloth, 7.4); });
    lessTax();
  } else if (why == "food") {
    if (remote(s) && s.eco.goods.at("food") < kept(s) * mouths(s)) add("road", "Fund the road to the other town, so more grain gets here", {"act", "road"}, [](State &t) { t.facts.priceFood *= 0.8; }, true);
    if (!dealFor(s, "food")) {
      const auto from = sellers(s, "food");
      const std::string who = from.empty() ? "umbeya" : from[0];
      add("fooddeal", "Buy cheaper food from " + partnerName(who), {"trade", who}, [](State &t) { t.facts.priceFood = 7; });
    }
    if (const double tariff = f.rule("tarFood"); tariff > 5) add("tarFoodDown", "Lower the grain tariff (farmers will feel it)", {"budget", "tarFood"}, [tariff](State &t) { t.facts.priceFood -= tariff * 0.04; });
    if (f.rule("bread") < 50) add("bread", "Pay part of everyone’s bread", {"budget", "bread"}, rule("bread", std::min(50.0, f.rule("bread") + 20)));
    lessTax();
  } else if (starts(why, "noclinic") || starts(why, "noschool")) clinicOrSchool(why);
  else if (why == "ferry") {
    add("bridge", "Fund the bridge over the river", {"build", "bridge"}, preview("bridge"), true);
    add("ferry", "Fund a second ferry, quick and cheap", {"build", "ferry"}, preview("ferry"));
  } else if (why == "far") add("tram", "Fund a tram line over the bridge", {"build", "tram"}, preview("tram"));
  else if (why == "unfair") add("wealth", "Tax large fortunes and share the money out", {"budget", "wealth"}, [](State &t) {
    const double y = t.eco.money.at("yara"), all = population(t);
    if (t.houses) { // shared out like the real tax, but at once
      const double x = pay(t, "yara", "state", y * 0.6, nullptr, By::Savings);
      for (const auto &h : t.groups) if (h.id != "yara") pay(t, "state", h.id, x * h.n / all);
      return;
    }
    t.eco.money.at("yara") = jsRound(y * 0.4);
    for (const auto &h : t.groups) if (h.id != "yara") t.eco.money.at(h.id) += jsRound((y * 0.6 * h.n) / all);
  });
  else if (why == "wealthtax") add("wealthless", "Lower the tax on fortunes", {"budget", "wealth"}, rule("wealth", 0));
  else if (why == "smoke" || why == "coalsmoke" || why == "smell") add("clean", "Fund tall chimneys and drains", {"build", "clean"}, preview("clean"));
  else if (why == "roads" || why == "roadshut" || why == "bridgeshut") roads(why);
  else if (why == "nohall") add("hall", "Fund a second festival hall", {"build", "hall"}, preview("hall"));
  else if (why == "nopark") add("park", here("Fund a park"), {"build", "park", d}, preview("park", d));
}
/** Every reason of the communist side */
void Search::planned(const std::string &why) {
  const auto rule = [&](const char *k) { return f.rule(k); };
  const auto food = [](double x) { return [x](State &t) { t.facts.queueFood *= x; calm(t, "food", x); }; };
  const auto cloth = [](double x) { return [x](State &t) { t.facts.queueCloth *= x; calm(t, "cloth", x); }; };
  const auto cold = [](double x) { return [x](State &t) { t.facts.cold *= x; }; };
  const auto clerks = [&] { add("clerks", "Move people to the shops, because the goods are there", {"budget", "shop"}, [=](State &t) { food(0.2)(t), cloth(0.2)(t); }); };
  const auto wage = [&] { set("wage", "Raise wages", "wage", std::min(50.0, rule("wage") + 4)); };
  const auto pension = [&] { set("pension", "Raise the pensions", "pension", std::min(150.0, rule("pension") + 30)); };
  const std::string work = p.work;
  if (why == "favours") {
    set("bywait", "Give homes to whoever has waited longest", "allot", ByWait);
    set("bywork", "Give homes to whoever works closest", "allot", ByWork);
  } else if (why == "list") {
    if (s.houses && allotment(s) != ByWait) set("bywait", "Give homes to whoever has waited longest, so everybody knows their turn", "allot", ByWait);
    add("flats", here("Order flats"), {"build", "flats", d}, preview("flats", d));
    land();
    add("crews", "Move more people to the building firm", {"budget", "build"}, {}, true);
  } else if (why == "queuefood") {
    if (s.eco.goods.at("food") > 20 && shopsLack(s) > 0) clerks();
    if (s.local && s.local->carts > 0) add("sendfood", "Have the other town send more grain", {"act", "send"}, food(0.5), true);
    if (!inland(s)) add("grain", "Order more grain from abroad", {"budget", "grain"}, food(0.5), true);
    add("farmhands", "Move people to the farm", {"budget", "farm"}, food(0.6));
    if (!f.reformed("plots")) add("plots", "Allow private plots", {"budget", "reforms"}, food(0.35));
  } else if (why == "queuecloth") {
    if (s.eco.goods.at("cloth") > 20 && shopsLack(s) > 0) clerks();
    if (inland(s)) add("sendcloth", "Have the other town send more cloth", {"act", "send"}, cloth(0.5), true);
    else add("millhands", "Move people to the mill", {"budget", "mill"}, cloth(0.6), true);
    if (s.mill.level < 6 && !inland(s)) add("looms", "Order new looms for the mill", {"build", "looms"}, cloth(0.4));
    if (rule("clothPrice") < 16) add("clothup", "Raise the price of cloth, so fewer people queue", {"budget", "clothPrice"}, cloth(0.7));
    if (!f.reformed("shops")) add("shops", "Allow small private shops", {"budget", "reforms"}, cloth(0.5));
  } else if (why == "food") {
    set("fooddown", "Lower the price of food", "foodPrice", std::max(3.0, rule("foodPrice") - 2));
    p.is("pension") ? pension() : wage();
  } else if (why == "cloth") set("clothdown", "Lower the price of cloth", "clothPrice", std::max(3.0, rule("clothPrice") - 2));
  else if (why == "rent" || why == "rentup") {
    const double v = std::max(1.0, rule("rentPrice") - 2);
    set("rentdown", "Lower the rent", "rentPrice", v, {}, [v](State &t) {
      t.facts.policy["rentPrice"] = v;
      for (auto &r : t.facts.rent) r.second = v;
    });
  } else if (why == "lowwage") wage();
  else if (why == "flatpay") set("spread", "Pay skilled work better", "spread", 30);
  else if (why == "pension") pension();
  else if (why == "pace") add("target", "Lower the targets, and let people rest", {"budget", "targets"}, [](State &t) {
    t.facts.tired *= 0.4;
    for (auto &x : t.facts.target) x.second = std::min(100.0, x.second);
  });
  else if (why == "moved") add("back", "Let people return to the work they know", {"budget", work}, [work](State &t) { for (auto &x : t.facts.shift) if (x.first == work) x.second = 0; });
  else if (why == "dearspirits") set("spiritsdown", "Lower the price of spirits", "spirits", std::max(2.0, rule("spirits") - 4));
  else if (why == "perks") set("perks", "Close the special shops for officials", "perks", 0);
  else if (why == "noperks") set("perksup", "Give officials more", "perks", 40);
  else if (why == "closed") add("exits", "Open the border again", {"act", "border"}, [](State &t) { t.facts.closed = false; });
  else if (why == "cold") {
    const auto sold = s.eco.sell.find("cloth");
    add("sellcloth", "Sell cloth abroad for foreign money", {"trade", "sell"}, sold != s.eco.sell.end() && sold->second ? Change() : Change(cold(0)), true);
    if (rule("grain") > 0) add("lessgrain", "Order less grain, so coal can be paid", {"budget", "grain"}, cold(0.4));
    if (rule("treats") != 0) set("lesstreats", "Bring in fewer goods from abroad", "treats", 0, {}, cold(0.4));
    add("loan", "Borrow foreign money", {"budget", "loan"}, cold(0));
  } else if (why == "nothing") {
    set("treats", "Bring in coffee, soap and shoes from abroad", "treats", std::min(100.0, rule("treats") + 40));
    if (s.firms.empty()) add("found", "Order a factory that makes things worth saving for", {"build", "industry"}, {}, true);
    else if (rule("home") < 100) add("home", "Sell more factory goods in your own shops", {"budget", "home"}, {}, true);
    add("clothup", "Raise the price of cloth, so savings return to the state", {"budget", "clothPrice"}, {}, true);
  } else if (why == "worn") add("repair", "Stop hoping, and replace the worn machines", {"budget", work}, [work](State &t) { t.facts.wear[work] = 100; });
  else if (why == "broke") add("print", "Print money, and pay for it with longer queues", {"budget", "print"}, [](State &t) { t.facts.broke = false; }, true);
  else if (why == "crowdedclass" || why == "untaught" || why == "nodegree") school(why);
  else if (why == "fever") fever(true);
  else if (starts(why, "noclinic") || starts(why, "noschool")) clinicOrSchool(why);
  else if (why == "ferry") {
    add("bridge", "Order the bridge over the river", {"build", "bridge"}, preview("bridge"), true);
    add("ferry", "Order a second ferry, quick and cheap", {"build", "ferry"}, preview("ferry"));
  } else if (why == "far") add("tram", "Order a tram line over the bridge", {"build", "tram"}, preview("tram"));
  else if (why == "roads" || why == "roadshut" || why == "bridgeshut") roads(why);
  else if (why == "noservice") add("service", "Send people to run canteens and laundries", {"budget", "service"}, [](State &t) {
    for (auto &x : t.facts.shift) x.second += x.first == "service" ? 16 : x.first == "port" ? -16 : 0;
  }, true);
  else if (why == "nohall") add("hall", "Order a larger festival hall", {"build", "hall"}, preview("hall"));
  else if (why == "nopark") add("park", here("Order a park"), {"build", "park", d}, preview("park", d));
  else if (why == "smoke" || why == "coalsmoke" || why == "smell") add("clean", "Order tall chimneys and drains", {"build", "clean"}, preview("clean"));
}
/** Wishes for a better life */
void Search::wish(const Reason &x) {
  const std::string why = x.why, k = x.facts.at("k").text();
  const bool plan = s.plan(), machines = k == "appliances";
  const auto rule = [&](const char *key) { return f.rule(key); };
  // Settings are tried without their effect on wages, as in the JavaScript rules
  const auto put = [&](const char *id, const char *text, const char *key, double v, Slow slow) { set(id, text, key, v, slow, [key, v](State &t) { t.facts.policy[key] = v; }); };
  const auto lightsFirst = [&] { if (rule("first") != 1) put("first", "Give homes their power first, and factories the rest", "first", 1, {}); };
  if (why == "nocoal") {
    const double n = std::max(20.0, std::min(200.0, std::ceil(coalNeed(s) * 4)));
    add("coalbuy", "Buy coal on the open market", {"trade", "sell"}, [n](State &t) { t.eco.goods["coal"] += n; }, "A ship needs a month");
    lightsFirst();
    if (rule("coal") < 12) put("coal", "Keep a larger store of coal", "coal", std::min(12.0, rule("coal") + 3), true);
    const auto from = sellers(s, "coal");
    if (!dealFor(s, "coal") && !from.empty()) add("coaldeal", "Buy coal from " + partnerName(from[0]) + ", for less than on the market", {"trade", from[0]}, {}, true);
    return;
  }
  if (why == "nopower" && f.power != 0) lightsFirst();
  if (why == "nopower" && f.power >= FULL) return add("turbines", build() + "new turbines for the power station", {"build", "turbines"}, preview("turbines"), "They need more coal");
  if (why == "nopower") return add("power", build() + (f.power != 0 ? "a larger" : "a") + " power station", {"build", "power"}, preview("power"), "Every home can use it from the first day");
  if (why == "nostreets") {
    if (!f.paved) add("streets", build() + "paved streets", {"build", "streets"}, preview("streets"), "Cars and carts stop sinking into the mud");
    if (f.roads < 82) add("roads", "Resurface the roads", {"build", "roads"}, preview("roads"));
    if (rule("upkeep") < 130) add("upkeep", "Spend more on upkeep", {"budget", "upkeep"}, [](State &t) { t.facts.roads = 90; }, true);
    return;
  }
  const bool noWorks = machines && !firmHere(s, "appliances");
  if (plan) {
    if (k == "tea") {
      if (rule("treats") < 100) put("treats", "Bring in more coffee, soap and shoes from abroad", "treats", std::min(100.0, rule("treats") + 20), "Costs foreign money");
      add("teabuy", "Buy tea from a partner or on the market", {"trade", "sell"}, [](State &t) {
        t.eco.goods["tea"] += 80;
        t.facts.leaf = std::min(1.0, t.facts.leaf + 0.5);
      }, "Costs foreign money");
    } else {
      if (rule("wares") < 100) put("wares", "Bring in household machines and cars from abroad", "wares", std::min(100.0, rule("wares") + 20), "Costs foreign money");
      if (noWorks) add("ownworks", "Order a factory for household machines", {"build", "industry"}, {}, true);
      if (machines && rule("home") < 100) add("home", "Sell more factory goods in your own shops", {"budget", "home"}, {}, true);
    }
    if (g.id == "tomas") {
      if (rule("pension") < 150) put("pension", "Raise the pensions", "pension", std::min(150.0, rule("pension") + 20), true);
    } else if (rule("wage") < 50) put("wage", "Raise wages", "wage", std::min(50.0, rule("wage") + 4), true);
    if (rule("foodPrice") > 3) put("fooddown", "Lower the price of food, so more is left", "foodPrice", std::max(3.0, rule("foodPrice") - 2), true);
    return;
  }
  if (k == "tea") {
    const auto from = sellers(s, "tea");
    if (!dealFor(s, "tea") && !from.empty()) {
      const auto unbound = std::find_if(from.begin(), from.end(), [&](const std::string &w) { return std::none_of(s.eco.deals.begin(), s.eco.deals.end(), [&](const Deal &x) { return x.who == w; }); });
      const std::string who = unbound == from.end() ? from[0] : *unbound;
      add("teadeal", "Buy tea from " + partnerName(who) + ", for less than the shops pay now", {"trade", who}, [who](State &t) {
        Deal x;
        x.who = who, x.good = "tea", x.offer = "bricks";
        x.size = 120, x.left = 24;
        x.price = quote(t, who, "tea");
        t.eco.deals.push_back(std::move(x));
      }, true);
    }
  } else {
    if (rule("tarGoods") > 0) put("tarGoods", "Lower the tariff on factory goods", "tarGoods", std::max(0.0, rule("tarGoods") - 20), true);
    if (noWorks) add("ownworks", "Invite a works that makes household machines", {"build", "industry"}, {}, true);
  }
  if (g.id == "tomas" && rule("pension") < 150) put("pension", "Raise the pensions", "pension", std::min(150.0, rule("pension") + 30), true);
  if (rule("tax") > 10) put("tax", "Lower the income tax, so more is left", "tax", std::max(10.0, rule("tax") - 4), true);
  if (rule("bread") < 50) put("bread", "Pay part of everyone’s bread, so more is left", "bread", std::min(50.0, rule("bread") + 20), true);
}
/** Long ways: cross the river faster, ride, or bring the building closer */
void Search::way(const std::string &why, const Reason &x) {
  if ((why == "waywork" || why == "wayrest") && s.plan() && allotment(s) != ByWork) slowly("bywork", "Give homes to whoever works closest", {"budget", "allot"}, rule("allot", ByWork), "Works over some months, a few families at a time");
  if (x.facts.at("cut").flag) {
    if (f.open) add("ferry", build() + "a second ferry until the bridge is repaired", {"build", "ferry"}, preview("ferry"));
    else {
      add("bridge", build() + "the bridge over the river", {"build", "bridge"}, preview("bridge"), true);
      add("ferry", build() + "a second ferry, quick and cheap", {"build", "ferry"}, preview("ferry"));
    }
  } else if (!f.tram) add("tram", build() + "a tram line over the bridge", {"build", "tram"}, preview("tram"));
  tramline();
  if (why == "wayclinic") add("clinic", here(build() + "a clinic"), {"build", "clinic", d}, preview("clinic", d));
  else if (why == "wayschool") add("school", here(build() + "a primary school"), {"build", "school", d}, preview("school", d));
  else if (why == "waypark") add("park", here(build() + "a park"), {"build", "park", d}, preview("park", d));
  else add("flats", here(build() + "flats") + ", so people can move closer to their work", {"build", "flats", d}, preview("flats", d), true);
}
/** Goods that wait for a cart: a shorter way, better roads, or more hands */
void Search::shop(const Reason &x) {
  const double was = cartStrain(s);
  const auto freed = [was](Change c) { return Change([was, c](State &t) { c(t); relieve(t, was); }); };
  if (x.facts.at("cut").flag) {
    if (!f.open) add("bridge", build() + "the bridge, so carts cross without waiting", {"build", "bridge"}, freed(preview("bridge")), true);
    if (!f.ferry2) add("ferry", build() + "a second ferry, quick and cheap", {"build", "ferry"}, freed(preview("ferry")));
  }
  if (f.strike && f.strike->at == "port") add("settle", "Settle the strike at the harbour: give them the raise", {"act", "settle"}, freed([](State &t) { t.facts.strike.reset(); }), "The carts drive again at once");
  if (s.plan()) add("carters", "Send more people to the harbour, who drive the carts", {"budget", "port"}, freed([](State &t) { for (auto &y : t.facts.shift) if (y.first == "port") y.second += 12; }), "Works within weeks");
  if (f.roads < 82) add("roads", "Resurface the roads, so carts get through", {"build", "roads"}, freed(preview("roads")));
  if (!f.paved) add("streets", build() + "paved streets, so carts are faster", {"build", "streets"}, freed(preview("streets")), "Carts stop sinking into the mud");
  if (f.rule("upkeep") < 130) add("upkeep", "Spend more on upkeep", {"budget", "upkeep"}, freed(repairAll), true);
  if (!s.plan() && x.facts.at("good").text() == "food" && !dealFor(s, "food")) {
    const auto from = sellers(s, "food");
    if (!from.empty()) add("fooddeal", "Buy cheaper food from " + partnerName(from[0]), {"trade", from[0]}, [](State &t) { t.facts.priceFood = 7; }, true);
  }
}
/** A youth and family centre in this district, unless there is one */
void Search::centre() { if (commcap::centre(s, d) == 0) slowly("centre", here(build() + "a youth and family centre"), {"build", "centre", d}, preview("centre", d), "Works over half a year to a year, for families with children first"); }
void Search::townJobs() { if (!s.plan() && f.rule("jobs") < 40) slowly("jobs", "Pay for public works, for those who have been out for longest", {"budget", "jobs"}, rule("jobs", std::min(40.0, f.rule("jobs") + 10)), true); }
/** Places in the state-run homes for the old. Offered only if they would help: the pension must leave enough after the own share, all places must be taken, and somebody without a home needs a free flat for the room. */
void Search::moreRooms(bool homeless) {
  if (homeless && !roomLeft(s)) return;
  if (!affords(s)) {
    if (f.rule("oldplaces") > 0 && f.rule("oldshare") > 0) slowly("oldshare", "Let residents of the homes for the old keep more of their pension, so the poorest can enter", {"budget", "oldshare"}, rule("oldshare", std::max(0.0, f.rule("oldshare") - 20)), "Works within weeks, if places are free");
    if (f.rule("oldplaces") > 0) return;
  }
  if (homesFull(s) && f.rule("oldplaces") < 60) slowly("oldplaces", "Pay for more places in homes for the old", {"budget", "oldplaces"}, rule("oldplaces", std::min(60.0, f.rule("oldplaces") + 10)), "Works within weeks");
}
/** Nothing to do at work, on the communist side. The answer depends on what is missing. */
void Search::stand(const Reason &x) {
  const std::string k = x.facts.at("k").text(), by = x.facts.at("by").text();
  if (by == "jam") add("repair", "Replace the worn machines, so work goes on", {"budget", k}, [k](State &t) { t.planned->still.erase(k); }, true);
  if (by == "power") add("power", f.power >= FULL ? "Order new turbines for the power station, or more coal for it" : "Order a power station, or more coal for it", {"build", growth(s)}, {}, true);
  if (by == "goods" || by == "site") add("material", "Buy what is missing on the market", {"trade", "market"}, [k](State &t) { t.planned->still.erase(k); }, true);
  add("away", "Send some of them where there is work", {"budget", k}, [k](State &t) { t.planned->still.erase(k); }, true);
}
/** Wishes and emergency homes are answered the same way on both sides */
void Search::shared(int need, const Reason &x) {
  const std::string why = x.why;
  if (need == More) wish(x);
  else if (starts(why, "way")) way(why, x);
  else if (why == "emptyshop") shop(x);
  else if (why == "standstill") stand(x);
  else if (why == "nohome" || why == "evicted") {
    add("camp", here("Put up emergency homes"), {"build", "camp", d}, preview("camp", d), "Ready in weeks, and gone in two years");
    if (p.is("pension")) moreRooms(true);
    if (why == "nohome") add("flats", here(build() + "flats"), {"build", "flats", d}, preview("flats", d), true), land();
    else { // so that the rent can be paid once a landlord takes them again
      if (p.is("pension") && f.rule("pension") < 150) add("pension", "Raise the pensions", {"budget", "pension"}, rule("pension", std::min(150.0, f.rule("pension") + 30)), true);
      if (!p.is("pension") && f.rule("dole") < 80) add("dole", "Raise jobless pay", {"budget", "dole"}, rule("dole", 80), true);
      if (f.rule("bread") < 50) add("bread", "Pay part of everyone’s bread", {"budget", "bread"}, rule("bread", std::min(50.0, f.rule("bread") + 20)), true);
      add("flats", here(build() + "flats"), {"build", "flats", d}, preview("flats", d), true);
    }
  } else if (why == "oldhome") { // a home of their own again
    if (!s.plan() && f.rule("pension") < 150) slowly("pension", "Raise the pensions, so the old can pay for a home of their own", {"budget", "pension"}, rule("pension", std::min(150.0, f.rule("pension") + 30)), "Works over some months");
    add("flats", here(build() + "flats"), {"build", "flats", d}, preview("flats", d), true);
  } else if (why == "ownshare") set("oldshare", "Let residents keep more of their pension", "oldshare", std::max(0.0, f.rule("oldshare") - 20));
  else if (why == "withkin" || why == "lodger") { // it ends when the pension pays for a home again
    if (f.rule("pension") < 150) slowly("pension", "Raise the pensions, so the old can pay for a home of their own", {"budget", "pension"}, rule("pension", std::min(150.0, f.rule("pension") + 30)), "Works over some months");
    moreRooms(false);
    if (f.rule("bread") < 50) slowly("bread", "Pay part of everyone’s bread", {"budget", "bread"}, rule("bread", std::min(50.0, f.rule("bread") + 20)), true);
    add("flats", here(build() + "flats") + ", so that rents fall", {"build", "flats", d}, preview("flats", d), true);
  } else if (why == "unsafe" || why == "shutters" || why == "ignored") { // the cause is long joblessness nearby. Nothing here works from one day to the next.
    if (why != "shutters" && f.rule("patrol") < 100) slowly("patrolup", "Send more patrols. Theft falls, and people feel watched", {"budget", "patrol"}, rule("patrol", std::min(100.0, f.rule("patrol") + 25)), "Works within weeks");
    centre();
    if (s.plan()) {
      slowly("clinic", here(build() + "a clinic") + ", so that doctors have time for those who drink", {"build", "clinic", d}, preview("clinic", d), "Works over a year or two");
      if (f.rule("spirits") < 20) slowly("spiritsup", "Raise the price of spirits. Less is drunk, and more is made at home", {"budget", "spirits"}, rule("spirits", std::min(20.0, f.rule("spirits") + 4)), true);
      return;
    }
    townJobs();
    if (f.rule("dole") < 80) slowly("dole", "Raise jobless pay, so fewer people fall that far", {"budget", "dole"}, rule("dole", 80), true);
    slowly("clinic", here(build() + "a clinic") + ", so that doctors have time for those who drink", {"build", "clinic", d}, preview("clinic", d), "Works over a year or two");
    add("industry", "Invite a new industry, so there is work again", {"build", "industry"}, {}, true);
    if (!count(s, "vocational")) add("vocational", "Fund a vocational school, so people can change trades", {"build", "vocational"}, {}, true);
  } else if (why == "watched") set("patroldown", "Send fewer patrols", "patrol", std::max(0.0, f.rule("patrol") - 25), "At once. Theft may come back");
  else if (why == "drink") {
    centre();
    slowly("clinic", here(build() + "a clinic") + ", so that doctors have time for them", {"build", "clinic", d}, preview("clinic", d), "Heals over a year or two");
    if (s.plan()) {
      const std::string by = x.facts.at("by").text();
      if (f.rule("spirits") < 20) slowly("spiritsup", "Raise the price of spirits. Less is drunk, and more is made at home", {"budget", "spirits"}, rule("spirits", std::min(20.0, f.rule("spirits") + 4)), true);
      if (by == "money" && f.rule("treats") < 100) add("treats", "Bring in coffee, soap and shoes, so money buys something better", {"budget", "treats"}, {}, true);
      if (by == "tired") add("target", "Lower the targets, and let people rest", {"budget", "targets"}, [](State &t) { t.facts.tired *= 0.4; for (auto &y : t.facts.target) y.second = std::min(100.0, y.second); }, true);
    }
    if (x.facts.at("idle").flag) {
      if (f.rule("dole") < 80) slowly("dole", "Raise jobless pay, so they fall more slowly", {"budget", "dole"}, rule("dole", 80), true);
      idle();
    }
  } else if (why == "arrears") {
    if (f.rule("dole") < 80) add("dole", "Raise jobless pay", {"budget", "dole"}, rule("dole", 80));
    if (f.rule("bread") < 50) add("bread", "Pay part of everyone’s bread", {"budget", "bread"}, rule("bread", std::min(50.0, f.rule("bread") + 20)));
    lessTax();
  }
  else if (why == "crowded" || why == "list") add("camp", here("Put up emergency homes"), {"build", "camp", d}, preview("camp", d), "Ready in weeks, and gone in two years");
  else if (why == "tents") add("flats", here(build() + "flats"), {"build", "flats", d}, preview("flats", d), true);
  else if (why == "fullpark") add("park", here(build() + "a larger park"), {"build", "park", d}, preview("park", d));
}

std::vector<Remedy> Search::run(const std::string &only) {
  auto list = worst(feelings);
  if (!only.empty()) list.erase(std::remove_if(list.begin(), list.end(), [&](int k) { return only != NEED_NAMES[k]; }), list.end());
  else if (list.size() > 4) list.resize(4);
  const auto at = [&](const Reason &x) { const Json *where = x.facts.find("d"); d = where && !where->text().empty() ? where->text() : base; };
  for (const int k : list) for (const auto &x : feelings.list[k].parts) { at(x); s.plan() ? planned(x.why) : market(x.why); }
  for (const int k : list) for (const auto &x : feelings.list[k].parts) { at(x); shared(k, x); }

  out.erase(std::remove_if(out.begin(), out.end(), [](const Remedy &r) { return !(r.gain > 0 || r.later || !r.note.empty()); }), out.end());
  for (auto &r : out) {
    const std::string tab = r.go[0], key = r.go.size() > 1 ? r.go[1] : "", at = r.go.size() > 2 ? r.go[2] : "";
    const Plan *plan = tab == "build" ? findPlan(key) : nullptr;
    r.busy = plan && std::any_of(s.projects.begin(), s.projects.end(), [&](const Project &q) { return q.plan == key && (at.empty() || q.d == at); });
    if (r.busy) continue;
    if (plan) r.no = block(s, *plan, at);
    else if (key == "doctors") r.no = noDoctors(s);
    else if (tab == "trade") if (const auto shut = s.eco.shut.find(key); shut != s.eco.shut.end() && shut->second != 0) r.no = "Its harbour is closed to you now.";
  }
  // what can be done now comes first, and a remedy that is blocked says why
  const auto size = [](const Remedy &r) { return r.gain != 0 ? r.gain : 0.5; };
  std::stable_sort(out.begin(), out.end(), [&](const Remedy &a, const Remedy &b) { return a.no.has_value() != b.no.has_value() ? !a.no : size(a) > size(b); });
  if (out.size() > 5) out.resize(5);
  return std::move(out);
}
} // namespace

std::vector<Remedy> remedies(State &s, const Group &g, const std::string &only) { return Search(s, g).run(only); }
std::vector<Remedy> remedies(State &s, const Household &h, const std::string &only) { return Search(s, s.group(h.group), &h).run(only); }
double previewGain(State &s, const Group &g, const Plan &plan, const std::string &d) { return jsRound(Search(s, g).gain(preview(plan, d))); }
std::vector<double> lifts(State &s, const Plan &plan, const std::string &d) {
  State t = bare(s);
  std::vector<double> out;
  measure(t);
  for (const auto &g : t.groups) out.push_back(-*g.mood);
  preview(plan, d)(t);
  measure(t);
  for (size_t i = 0; i < out.size(); i++) out[i] += *t.groups[i].mood;
  return out;
}

Json Remedy::write() const {
  Json j = Json::object();
  j["id"] = id, j["text"] = text, j["go"] = Json::list(go), j["gain"] = gain;
  if (!note.empty()) j["slow"] = note;
  else if (later) j["slow"] = true;
  j["busy"] = busy;
  j["no"] = no ? Json(*no) : Json();
  return j;
}
} // namespace commcap
