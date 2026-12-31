#include "mayor.hpp"
#include "country.hpp"
#include "decisions.hpp"
#include "firms.hpp"
#include "households.hpp"
#include "learning.hpp"
#include "ledger.hpp"
#include "needs.hpp"
#include "planning.hpp"
#include "politics.hpp"
#include "questions.hpp"
#include "remedies.hpp"
#include "street.hpp"
#include "works.hpp"
#include <algorithm>
#include <cctype>

namespace commcap {
namespace {
// By stars, 1 to 5: weeks between two rounds, decisions in a round, how often the best answer is missed, how many needs are looked at,
// how many sites are open at once, what is wasted on top of every price, and whether all people are weighed before something is built
struct Skill { int every, acts; double miss; size_t sight, sites; double waste; bool weighs; };
constexpr Skill SKILLS[] = {{24, 1, 0.6, 1, 1, 0.5, false}, {16, 1, 0.45, 2, 1, 0.35, false}, {8, 1, 0.25, 4, 2, 0.2, true}, {6, 1, 0.12, 6, 3, 0.1, true}, {4, 2, 0.05, 8, 3, 0, true}};
constexpr double PAY[] = {40, 80, 130, 190, 260};
constexpr int NOTICE = 3, SETTLE = 12, YEARLY = 48, HALF = 24, NEWPOOL = 96, MOST = 1500;
constexpr double SAVINGS = 20000; // enough for everything but the bridge
constexpr double KEEP = 3000; // a mayor never spends the last money of the country
constexpr const char *NAMES[] = {"Ilse Tarrant", "Bram Okoye", "Nadia Verhoeven", "Tobias Lind", "Leila Marchetti", "Osman Reyes", "Greta Halloran", "Paulo Ferreira", "Yusra Demir", "Anton Kivi", "Mirela Stan", "Kwame Asante",
                                "Signe Dahl", "Rafael Quint", "Noor Haddad", "Emil Sorge", "Tamar Levan", "Jonas Pike", "Chidi Eze", "Vera Lindqvist", "Hana Sato", "Marcus Bell", "Ines Carvalho", "Pavel Novak"};
constexpr int NAMED = static_cast<int>(std::size(NAMES));

using Entry = std::pair<const char *, Json>;
Json action(std::initializer_list<Entry> list) { Json j = Json::object(); for (const auto &x : list) j[x.first] = x.second; return j; }
std::string small(std::string t) { for (auto &c : t) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c))); return t; }
Json write(const Applicant &x, int wins) { Json j = Json::object(); j["id"] = x.id, j["stars"] = x.stars, j["name"] = x.name, j["pay"] = salary(x.stars, wins); return j; }
Applicant applicant(const Json &j) { return {j.at("id").integer(), j.at("stars").integer(), j.at("name").text()}; }
bool left(const Mayor &m, const std::string &key, int week) { const auto x = m.off.find(key); return x != m.off.end() && x->second > week; }

/** One mayor at work in one town, which holds the treasury for the moment */
struct Desk {
  State &s;
  Mayors &all;
  Mayor &m;
  const Skill &skill;
  double cash() const { return s.eco.money.at("state"); }
  void note(const std::string &text, double cost) {
    Json x = Json::object();
    x["w"] = s.week, x["text"] = text, x["cost"] = cost;
    m.done.items.insert(m.done.items.begin(), std::move(x));
    if (m.done.items.size() > 12) m.done.items.resize(12);
  }
  /** Gives an order and takes from the budget what it cost at once */
  bool order(const Json &a, const std::string &text) {
    const double was = cash();
    if (act(s, a, true)) return false;
    const double cost = std::max(0.0, was - cash());
    m.fund -= cost;
    if (!text.empty()) note(text, cost);
    return true;
  }
  /** The settings of one town. They cost something every week, and all of them together may take a part of the budget. */
  bool set(const std::string &k, double by, const std::string &text) {
    if (left(m, k, s.week)) return false;
    const auto weekly = [&] { return k == "patrol" ? patrolCost(s) : s.facts.rule(k.c_str()) * (k == "jobs" ? 36 : k == "oldplaces" ? 13 : k == "grain" ? 10 : 0); };
    const double was = s.facts.rule(k.c_str()), cost = weekly();
    if (act(s, action({{"t", "policy"}, {"k", k}, {"v", was + by}}), true) || s.facts.rule(k.c_str()) == was) return false;
    const double more = weekly() - cost;
    if (more > 0 && m.runs + more > m.budget * 0.6) { act(s, action({{"t", "policy"}, {"k", k}, {"v", was}}), true); return false; }
    m.runs += more;
    m.off[k] = s.week + HALF; // it needs time to work
    note(text, 0);
    return true;
  }
  bool send(const std::string &to, double n) {
    if (left(m, to, s.week)) return false;
    const std::pair<std::string, double> *from = nullptr;
    const auto h = hands(s);
    for (const auto &x : h) if (x.first != to && x.first != "shop" && exists(s, x.first) && !left(m, x.first, s.week) && x.second - n > 18 && (!from || x.second > from->second)) from = &x;
    if (!from || !order(action({{"t", "move"}, {"from", from->first}, {"to", to}, {"n", n}}), "Moved people to other work")) return false;
    m.off[to] = m.off[from->first] = s.week + SETTLE;
    return true;
  }
  double costs(const Plan &plan, const std::string &d) const { return jsRound(price(s, plan, *findBid(s.plan() ? "state" : "solid"), d) * (1 + skill.waste)); }
  double promised() const { double n = 0; for (const auto &p : m.plans) n += p.cost; return n; }
  double most() const { return std::max(SAVINGS, m.budget * 20); }
  bool mayBuild(const std::string &id) const {
    return !left(m, "build:" + id, s.week) && s.projects.size() + m.plans.size() < skill.sites && std::none_of(s.projects.begin(), s.projects.end(), [&](const Project &p) { return p.plan == id; }) &&
           std::none_of(m.plans.begin(), m.plans.end(), [&](const Proposal &p) { return p.plan == id; });
  }
  bool announce(const Plan &plan, const std::string &d, const std::string &group, const std::string &need) {
    const std::string id = plan.id;
    if (!mayBuild(id)) return false;
    const double cost = costs(plan, d);
    if (cost + promised() > m.fund || cost + KEEP > cash()) return false;
    Proposal p;
    p.id = ++all.ids, p.due = s.week + NOTICE, p.plan = id, p.d = d, p.group = group, p.need = need, p.cost = cost;
    p.text = std::string(plan.name) + (plan.where && !d.empty() ? " in " + districtName(d) : "");
    m.plans.push_back(std::move(p));
    return true;
  }
  /** What a building would do for everybody in town. Homes count for those who have none, although nobody feels that at once. */
  double worth(const Plan &plan, const std::string &d) const {
    double v = 0;
    const auto up = lifts(s, plan, d);
    for (size_t i = 0; i < up.size(); i++) v += up[i] * s.groups[i].n;
    const std::string id = plan.id;
    if (id == "flats" || id == "land") v += 40 * std::max(0.0, population(s) - homes(s));
    return v;
  }
  /** Good mayors compare all buildings that anybody asks for, by what they do for the whole town and what they cost */
  bool compare(const std::vector<std::pair<Remedy, std::pair<std::string, std::string>>> &wanted) {
    std::vector<std::pair<double, const std::pair<Remedy, std::pair<std::string, std::string>> *>> ranked;
    std::vector<std::string> seen;
    for (const auto &x : wanted) {
      const std::string key = x.first.go[1], d = x.first.go.size() > 2 ? x.first.go[2] : "";
      const Plan *plan = findPlan(key);
      if (!plan || left(m, "build:" + key, s.week) || std::find(seen.begin(), seen.end(), key + d) != seen.end()) continue;
      seen.push_back(key + d);
      const double v = worth(*plan, d) / (price(s, *plan, *findBid(s.plan() ? "state" : "solid"), d) + 2000) * (m.wish == x.second.second ? 3 : 1);
      if (v > 0) ranked.push_back({v, &x});
    }
    std::stable_sort(ranked.begin(), ranked.end(), [](const auto &a, const auto &b) { return a.first > b.first; });
    double wait = 0; // the best that the savings can still reach: a mayor does not spend them on something half as useful
    for (const auto &r : ranked) {
      const auto &x = *r.second;
      const Plan &plan = *findPlan(x.first.go[1]);
      const std::string d = x.first.go.size() > 2 ? x.first.go[2] : "";
      if (r.first * 2 < wait) break;
      if (announce(plan, d, x.second.first, x.second.second)) return true;
      if (const double cost = costs(plan, d); mayBuild(plan.id) && cost <= most() && cost + KEEP <= cash()) wait = std::max(wait, r.first);
    }
    return false;
  }
  bool industry() {
    if (s.plan()) {
      if (m.fund < 12000 || cash() < 12000 + KEEP) return false;
      for (const char *k : {"furniture", "appliances", "cannery", "engines"}) if (order(action({{"t", "found"}, {"k", k}}), "Founded a new factory")) return true;
      return false;
    }
    for (const char *k : {"furniture", "appliances", "cannery", "engines"}) if (courts(s, k, "none").ok && order(action({{"t", "invite"}, {"k", k}, {"pull", "none"}}), "Invited a firm")) return true;
    return false;
  }
  /** Whether a mayor may do this at all. The rest is for the player. */
  bool forMayor(const Remedy &x) const {
    static const char *const COUNTRY[] = {"border", "send", "road"}; // these concern the other town too
    static const char *const OWN[] = {"clerks", "farmhands", "millhands", "crews", "service", "carters", "repair", "jobs", "oldplaces", "patrolup", "patroldown", "grain"};
    const std::string &tab = x.go[0];
    return tab == "build" || (tab == "act" && x.go.size() > 1 && std::none_of(std::begin(COUNTRY), std::end(COUNTRY), [&](const char *k) { return x.go[1] == k; })) || std::any_of(std::begin(OWN), std::end(OWN), [&](const char *k) { return x.id == k; });
  }
  /** Carries out one remedy. False when it is not for a mayor, or not possible now. */
  bool carryOut(const Remedy &x, const std::string &group, const std::string &need) {
    if (x.no || x.busy) return false;
    const std::string tab = x.go[0], key = x.go.size() > 1 ? x.go[1] : "";
    if (tab == "build" && key == "industry") return m.who.stars > 2 && !left(m, "industry", s.week) && industry();
    if (const Plan *plan = tab == "build" ? findPlan(key) : nullptr) return announce(*plan, x.go.size() > 2 ? x.go[2] : "", group, need);
    if (tab == "act") return m.fund > 0 && order(action({{"t", key}}), x.id == "doctors" ? "Called doctors from abroad" : "Settled a dispute");
    if (x.id == "clerks") return send("shop", std::max(4.0, shopsLack(s)));
    for (const auto &c : {std::pair{"farmhands", "farm"}, {"millhands", "mill"}, {"crews", "build"}, {"service", "service"}, {"carters", "port"}}) if (x.id == c.first) return send(c.second, 6);
    if (x.id == "repair") return m.fund > 0 && !left(m, key, s.week) && order(action({{"t", "repair"}, {"k", key}}), "Replaced worn machines");
    if (x.id == "jobs") return set("jobs", 10, "Paid for public works");
    if (x.id == "oldplaces") return set("oldplaces", 10, "Paid for more places in the homes for the old");
    if (x.id == "patrolup") return set("patrol", 25, "Sent more patrols");
    if (x.id == "patroldown") return set("patrol", -25, "Sent fewer patrols");
    if (x.id == "grain") return set("grain", 40, "Ordered more grain");
    return false;
  }
  /** Buys what the sites wait for, and keeps the machines of the state firms alive */
  void supply() {
    for (const auto &p : s.projects) {
      if (!p.wait || *p.wait == "money") continue;
      for (const char *g : {"timber", "bricks", "machines"}) {
        const double whole = findPlan(p.plan)->needs(g);
        double n = whole - std::floor((whole * p.paid) / 4) - s.eco.goods.at(g);
        for (const auto &o : s.eco.orders) if (o.g == g) n -= o.n;
        if (n > 0 && cash() > KEEP) order(action({{"t", "buy"}, {"g", g}, {"n", std::min(100.0, n)}}), std::string("Bought ") + goodName(g) + " for the building sites");
      }
    }
    if (!s.plan()) return;
    std::vector<std::string> worn;
    for (const auto &w : s.facts.wear) if (w.second < 55 && exists(s, w.first) && !left(m, w.first, s.week)) worn.push_back(w.first);
    for (const auto &k : worn) {
      if (m.fund <= 0 || cash() < KEEP) break;
      if (s.eco.goods.at("machines") < 2 && std::none_of(s.eco.orders.begin(), s.eco.orders.end(), [](const Order &o) { return o.g == "machines" && o.n; })) order(action({{"t", "buy"}, {"g", "machines"}, {"n", 2}}), "Bought machines");
      order(action({{"t", "repair"}, {"k", k}}), "Replaced worn machines");
    }
  }
  void begin() {
    for (size_t i = 0; i < m.plans.size();) {
      if (m.plans[i].due > s.week) { i++; continue; }
      const Proposal p = m.plans[i];
      m.plans.erase(m.plans.begin() + static_cast<std::ptrdiff_t>(i));
      Json a = action({{"t", "build"}, {"plan", p.plan}, {"bid", s.plan() ? "state" : "solid"}});
      if (!p.d.empty()) a["d"] = p.d;
      if (cash() < p.cost + KEEP) continue;
      const double was = m.fund;
      if (!order(a, "")) continue;
      const double lost = p.cost - jsRound(p.cost / (1 + skill.waste));
      if (lost > 0) pay(s, "state", "abroad", lost, "Mayors"); // badly planned, and nobody has anything from it
      m.fund = was - p.cost; // paid in parts by the treasury, but promised as a whole
      note("Ordered: " + small(p.text), p.cost);
    }
  }
  void round() {
    struct Subject { std::string id, k; double x; };
    std::vector<Subject> list;
    const auto felt = allNeeds(s);
    for (size_t i = 0; i < felt.size(); i++)
      for (const int k : worst(felt[i])) list.push_back({s.groups[i].id, NEED_NAMES[k], felt[i].list[static_cast<size_t>(k)].pain * s.groups[i].n * (m.wish == NEED_NAMES[k] ? 4 : 1)});
    std::stable_sort(list.begin(), list.end(), [](const Subject &a, const Subject &b) { return a.x != b.x ? a.x > b.x : a.id + a.k < b.id + b.k; });
    int acts = 0;
    size_t seen = 0; // needs that a mayor can do something about
    m.plea = Json();
    if (skill.weighs) {
      std::vector<std::pair<Remedy, std::pair<std::string, std::string>>> wanted;
      for (size_t i = 0; i < std::min<size_t>(list.size(), 24); i++)
        for (auto &r : remedies(s, s.group(list[i].id), list[i].k)) if (!r.no && !r.busy && r.go[0] == "build" && r.go.size() > 1 && r.go[1] != "industry") wanted.push_back({std::move(r), {list[i].id, list[i].k}});
      acts += compare(wanted);
    }
    for (const auto &x : list) {
      const bool busy = acts >= skill.acts; // then only a plea is still looked for
      if (seen >= skill.sight || (busy && !m.plea.isNull())) break;
      bool miss = next(all.rng) < skill.miss, mine = false; // miss: sees a way out, but not the best one
      for (const auto &r : remedies(s, s.group(x.id), x.k)) {
        if (r.no || r.busy || (r.gain < 1 && !r.later)) continue; // nobody would feel it
        if (!forMayor(r)) {
          if (m.plea.isNull() && !mine) m.plea = action({{"w", s.week}, {"need", x.k}, {"group", x.id}, {"text", r.text}, {"go", Json::list(r.go)}});
          continue;
        }
        mine = true;
        if (busy) break;
        if (miss) { miss = false; continue; }
        if (skill.weighs && r.go[0] == "build" && r.go.size() > 1 && r.go[1] != "industry") continue; // these were compared already
        if (carryOut(r, x.id, x.k)) { acts++; break; }
      }
      seen += mine;
    }
  }
  void work() {
    pay(s, "state", "rosa", salary(m.who.stars, all.wins), "Mayors");
    m.fund = std::min(std::max(m.fund, 0.0) + m.budget - std::max(0.0, m.runs), most());
    // Questions in the seat can concern the whole country, so the player answers them. So does a run on the bank: it can cost a hundred times the budget of a mayor.
    if (!s.local->seat && !s.eco.ask.isNull() && s.eco.ask.at("id").text() != "bankrun") {
      const std::string id = s.eco.ask.at("id").text();
      int v = cash() < 9000 || m.fund < 2000 ? 1 : 0;
      if (m.who.stars < 3 && next(all.rng) < skill.miss) v = 1 - v; // does not think it through
      else if (v == harshAnswer(id)) v = 1 - v;
      order(action({{"t", "answer"}, {"id", id}, {"v", std::min(v, answers(id) - 1)}}), "Answered a question from the town");
    }
    begin();
    if ((s.week - m.since) % std::max(4, skill.every / 2) == 2) supply();
    if ((s.week - m.since) % skill.every == 1) round();
  }
};
void warn(State &s, Office &o) {
  if (s.week % 4) return;
  const int here = roundInt(support(s) / population(s) * 100);
  o.past.push_back(here);
  if (o.past.size() > 7) o.past.erase(o.past.begin());
  const int level = here < 20 ? 2 : here < 40 ? 1 : 0;
  std::string kind;
  if (level > o.level) kind = level == 2 ? "below20" : "below40";
  else if (o.past.front() - here >= 10 && s.week - o.fell >= HALF) kind = "fall";
  if (level > o.level || here >= (o.level == 2 ? 24 : 44)) o.level = level; // a town at the line does not warn every month
  if (kind.empty()) return;
  if (kind == "fall" || o.past.front() - here >= 10) o.fell = s.week;
  const auto felt = allNeeds(s, false);
  double most = -1;
  Json a = Json::object();
  a["w"] = s.week, a["kind"] = kind, a["here"] = here, a["was"] = o.past.front();
  for (size_t i = 0; i < felt.size(); i++) for (int k = 0; k < NEEDS; k++) if (const double x = felt[i].list[static_cast<size_t>(k)].pain * s.groups[i].n; x > most) most = x, a["need"] = NEED_NAMES[k], a["group"] = s.groups[i].id;
  o.alert = std::move(a);
  say(s, kind == "fall" ? "Support in this town has fallen by " + std::to_string(o.past.front() - here) + " points in half a year." : "Only " + std::to_string(here) + "% of this town are still behind you.", "bad");
}
} // namespace

double salary(int stars, int wins) { return jsRound(PAY[std::clamp(stars, 1, 5) - 1] * std::max(0.4, 1 - 0.2 * wins)); }
void applicants(Country &c, int i) {
  const State &s = c.town(i);
  Office &o = c.mayors.town[static_cast<size_t>(i)];
  if (!o.pool.empty() && s.week - o.renewed < NEWPOOL) return;
  int32_t &rng = c.mayors.rng;
  const double learned = clamp((basic(s) + training(s)) / 2, 0, 1);
  const int most = c.mayors.wins ? 5 : 4, best = std::clamp(roundInt(1 + learned * 4 + next(rng) - 0.5 + (c.mayors.wins ? 0.5 : 0)), 2, most);
  o.pool.clear(), o.renewed = s.week;
  for (int k = 0; k < 3; k++) {
    std::string name;
    const auto taken = [&] { for (const auto &t : c.mayors.town) { if (t.mayor && t.mayor->who.name == name) return true; for (const auto &x : t.pool) if (x.name == name) return true; } return false; };
    for (int at = floorInt(next(rng) * NAMED);; at++) if (name = NAMES[at % NAMED]; !taken()) break;
    o.pool.push_back({++c.mayors.ids, std::max(1, best - k), name});
  }
}
void mayorsWeek(Country &c) {
  for (int i = 0; i < 2; i++) {
    applicants(c, i);
    Office &o = c.mayors.town[static_cast<size_t>(i)];
    if (!o.mayor || c.town(i).foe.power || !c.town(i).over.isNull()) continue;
    holding(c, i, [&](State &s) {
      Desk{s, c.mayors, *o.mayor, SKILLS[o.mayor->who.stars - 1]}.work();
      warn(s, o);
      follow(s);
    });
  }
}
std::optional<std::string> actMayor(Country &c, int i, const Json &a) {
  Office &o = c.mayors.town[static_cast<size_t>(i)];
  const State &s = c.town(i);
  const std::string what = a.word("do");
  const Json *n = a.find("n");
  if (s.foe.power) return "Your opponent governs now, and the mayors do not work.";
  if (!s.over.isNull()) return "The vote is over.";
  if (what == "hire") {
    const auto x = std::find_if(o.pool.begin(), o.pool.end(), [&](const Applicant &p) { return n && p.id == n->number(); });
    if (x == o.pool.end()) return "This person is not looking for the office any more.";
    Mayor m;
    m.who = *x, m.since = s.week, m.budget = o.mayor ? o.mayor->budget : 400;
    o.pool.erase(x), o.mayor = std::move(m), o.past.clear(), o.level = 0;
    applicants(c, i); // when nobody is left
    return {};
  }
  if (!o.mayor) return "This town has no mayor.";
  Mayor &m = *o.mayor;
  if (what == "fire") { o.mayor.reset(); return {}; }
  if (what == "budget") {
    if (!n || !(n->number() >= 0) || n->number() > MOST) return "A mayor gets between 0 and 1,500 crowns a week.";
    m.budget = jsRound(n->number());
    return {};
  }
  if (what == "wish") {
    const std::string k = a.word("k");
    if (!k.empty() && std::none_of(NEED_NAMES.begin(), NEED_NAMES.end(), [&](const char *x) { return k == x; })) return "Unknown need.";
    m.wish = k;
    return {};
  }
  if (what == "veto") {
    const auto p = std::find_if(m.plans.begin(), m.plans.end(), [&](const Proposal &x) { return n && x.id == n->number(); });
    if (p == m.plans.end()) return "It is too late to stop this.";
    m.off["build:" + p->plan] = s.week + YEARLY;
    m.plans.erase(p);
    return {};
  }
  return "Unknown decision.";
}
void respect(Country &c, int i, const Json &a) {
  Office &o = c.mayors.town[static_cast<size_t>(i)];
  if (!o.mayor) return;
  const std::string t = a.word("t");
  const int until = c.town(i).week + HALF;
  const auto keep = [&](const std::string &k) { o.mayor->off[k] = std::max(o.mayor->off[k], until); };
  if (t == "policy" && townSetting(a.word("k"))) keep(a.word("k"));
  else if (t == "move") keep(a.word("from")), keep(a.word("to"));
  else if (t == "repair") keep(a.word("k"));
  else if (t == "build") keep("build:" + a.word("plan"));
  else if (t == "found" || t == "invite") keep("industry");
}
void reelected(Country &c) {
  c.mayors.wins++;
  for (auto &o : c.mayors.town) {
    if (o.mayor) o.mayor->who.stars = std::min(5, o.mayor->who.stars + 1);
    o.pool.clear(); // word gets round, and better people apply
  }
  for (int i = 0; i < 2; i++) applicants(c, i);
}
Mayors Mayors::read(const Json &j) {
  Mayors r;
  r.rng = static_cast<int32_t>(j.at("rng").number()), r.wins = j.at("wins").integer(), r.ids = j.at("ids").integer();
  for (size_t i = 0; i < 2; i++) {
    const Json &x = j.at("town").items.at(i);
    Office &o = r.town[i];
    for (const auto &p : x.at("pool").items) o.pool.push_back(applicant(p));
    o.renewed = x.at("renewed").integer(), o.level = x.at("level").integer(), o.fell = x.at("fell").integer(), o.alert = x.at("alert");
    for (const auto &p : x.at("past").items) o.past.push_back(p.integer());
    const Json *y = x.find("mayor");
    if (!y || y->isNull()) continue;
    Mayor m;
    m.who = applicant(y->at("who")), m.since = y->at("since").integer(), m.budget = y->at("budget").number(), m.fund = y->at("fund").number(), m.runs = y->at("runs").number(), m.wish = y->at("wish").text(), m.done = y->at("done"), m.plea = y->at("plea");
    for (const auto &p : y->at("plans").items) m.plans.push_back({p.at("id").integer(), p.at("due").integer(), p.at("plan").text(), p.at("d").text(), p.at("group").text(), p.at("need").text(), p.at("text").text(), p.at("cost").number()});
    for (const auto &p : y->at("off").members) m.off[p.first] = p.second.integer();
    o.mayor = std::move(m);
  }
  return r;
}
Json Mayors::write() const {
  Json j = Json::object();
  j["rng"] = static_cast<int>(rng), j["wins"] = wins, j["ids"] = ids, j["town"] = Json::array();
  for (const auto &o : town) {
    Json x = Json::object(), pool = Json::array(), past = Json::array();
    for (const auto &p : o.pool) pool.items.push_back(commcap::write(p, wins));
    for (const int p : o.past) past.items.push_back(Json(p));
    x["pool"] = std::move(pool), x["renewed"] = o.renewed, x["level"] = o.level, x["fell"] = o.fell, x["alert"] = o.alert, x["past"] = std::move(past);
    if (o.mayor) {
      const Mayor &m = *o.mayor;
      Json y = Json::object(), plans = Json::array(), off = Json::object();
      for (const auto &p : m.plans) {
        Json q = Json::object();
        q["id"] = p.id, q["due"] = p.due, q["plan"] = p.plan, q["d"] = p.d, q["group"] = p.group, q["need"] = p.need, q["text"] = p.text, q["cost"] = p.cost;
        plans.items.push_back(std::move(q));
      }
      for (const auto &p : m.off) off[p.first] = p.second;
      y["who"] = commcap::write(m.who, wins), y["since"] = m.since, y["budget"] = m.budget, y["fund"] = m.fund, y["runs"] = m.runs, y["wish"] = m.wish, y["done"] = m.done, y["plea"] = m.plea, y["plans"] = std::move(plans), y["off"] = std::move(off);
      x["mayor"] = std::move(y);
    }
    j["town"].items.push_back(std::move(x));
  }
  return j;
}
} // namespace commcap
