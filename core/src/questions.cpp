#include "questions.hpp"
#include "bank.hpp"
#include "deals.hpp"
#include "electric.hpp"
#include "ledger.hpp"
#include "people.hpp"
#include "planning.hpp"
#include "politics.hpp"
#include "prices.hpp"
#include "profile.hpp"
#include "works.hpp"
#include <algorithm>

namespace commcap {
namespace {
using Ids = std::vector<std::string>;
double &rule(State &s, const char *k) { return s.facts.policy[k]; }
void trust(State &s, const std::string &who, double v) { double &t = s.eco.trust.at(who); t = clamp(t + v, 0, 100); }
bool shut(const State &s, const std::string &who) { const auto x = s.eco.shut.find(who); return x != s.eco.shut.end() && x->second != 0; }
bool taken(const State &s, const std::string &who) { return s.eco.taken.find(who) != s.eco.taken.end(); }
bool dealWith(const State &s, const std::string &who) { return std::any_of(s.eco.deals.begin(), s.eco.deals.end(), [&](const Deal &d) { return d.who == who; }); }
double covered(const State &s) { return std::min(1.0, ((count(s, "clinic") + (s.facts.ward != 0 ? 1 : 0)) * 230.0) / population(s)); }
/** People die, from the largest groups first */
int lose(State &s, double n) {
  int k = 0;
  for (int i = 0; i < n; i++) {
    Group *g = nullptr;
    for (auto &x : s.groups) if (x.n > 9 && x.n - x.moved - x.out > 0 && (!g || x.n > g->n || (x.n == g->n && x.id < g->id))) g = &x;
    if (!g) continue;
    g->n--;
    s.folk.dead++;
    k++;
  }
  return k;
}
void flood(State &s, double part) {
  std::vector<Lot *> low;
  for (auto &l : s.lots) if (l.kind == "cottage" && l.low && l.on) low.push_back(&l);
  const int n = std::min(static_cast<int>(low.size()), roundInt(14 * part));
  for (int i = 0; i < n; i++) {
    const int at = floorInt(next(s.rng) * low.size());
    low[at]->on = 0;
    low.erase(low.begin() + at);
  }
  Facts &f = s.facts;
  f.water = 9;
  f.roads = std::max(0.0, f.roads - 26 * part);
  if (f.open) f.bridgeCond = std::max(0.0, f.bridgeCond - 30 * part);
  like(s, {}, -5 * part);
  say(s, "The river has flooded the low streets. " + std::to_string(n) + " houses are gone, and the roads are damaged.", "bad");
}
/** Strikes come when trust is low */
void strike(State &s, const char *who, const char *at, double weeks, const char *out, const char *back) {
  if (next(s.rng) < clamp(1.1 - s.group(who).trust / 90, 0.15, 0.9)) {
    s.facts.strike = Strike{at, weeks};
    say(s, out, "bad", who);
  } else say(s, back, "note", who);
}
void honesty(State &s, double v, double least) { for (auto &b : s.planned->bosses) b.second.honest = std::max(least, b.second.honest + v); }

// ---------- What each answer does. The words are in js/stories.js. ----------
void breadline(State &s, int v) {
  if (v == 0) { pay(s, "state", "abroad", 7000, "Grain from abroad"); make(s, "food", 900); like(s, {"tomas", "rosa", "palesa"}, 5); }
  else if (v == 1) { rule(s, "foodPrice") = std::min(14.0, rule(s, "foodPrice") + 3); like(s, {}, -4); party(s, -3); }
  else { like(s, {}, -5); party(s, 5); }
}
void books(State &s, int v) {
  const std::string k = s.eco.asks.word("firm");
  auto &bosses = s.planned->bosses;
  const auto b = bosses.find(k);
  if (v == 0) {
    Boss fresh = newBoss(s);
    fresh.honest = 0.85;
    bosses[k] = fresh;
    s.planned->book = {{"food", 0}, {"cloth", 0}};
    party(s, -8);
    like(s, {}, 3);
  } else if (v == 1) {
    if (b != bosses.end()) b->second.honest = std::min(0.9, b->second.honest + 0.25);
    s.facts.target[k] = std::min(100.0, s.facts.target[k]);
    party(s, -2);
  } else {
    if (b != bosses.end()) b->second.honest = std::max(0.05, b->second.honest - 0.3);
    party(s, 6);
    like(s, {"rosa", "amara", "davi"}, -6);
  }
}
void more(State &s, int v) {
  if (v == 0) {
    for (const char *k : {"mill", "kiln"}) s.facts.target[k] = std::min(140.0, s.facts.target[k] + 20);
    party(s, 7);
    like(s, {"amara", "davi", "themba", "palesa"}, -5);
  } else if (v == 1) { party(s, -7); like(s, {"amara", "themba"}, 5); }
  else { honesty(s, -0.2, 0.05); party(s, 4); }
}
void nephew(State &s, int v) {
  double &perks = rule(s, "perks");
  if (v == 0) { party(s, 7); like(s, {"palesa", "themba", "amara", "karel"}, -7); perks = std::min(100.0, perks + 10); }
  else if (v == 1) party(s, -5);
  else { party(s, -10); like(s, {}, 5); perks = std::max(0.0, perks - 10); }
}
void borderAsk(State &s, int v) {
  if (v == 0) {
    for (const char *id : {"nandi", "davi"}) { Group &g = s.group(id); if (const int k = std::min(3, g.n - 9); k > 0) leave(s, g, k); }
    like(s, {}, 3);
    party(s, -4);
  } else if (v == 1) {
    rule(s, "spread") = std::min(60.0, rule(s, "spread") + 20);
    like(s, {"nandi", "davi", "rosa", "karel"}, 8);
    like(s, {"themba", "amara", "baraka"}, -3);
  } else { s.facts.closed = true; like(s, {}, -7); party(s, 6); }
}
void quay(State &s, int v) {
  if (v == 0) { s.facts.raid = 60; like(s, {"jonah", "ines", "palesa"}, -7); party(s, 3); }
  else if (v == 1) { s.planned->black = std::min(1.0, s.planned->black + 0.1); like(s, {"jonah", "ines"}, 3); }
  else { s.facts.reforms["shops"] = s.week; s.planned->reformAt = s.week; party(s, -11); like(s, {"ines", "jonah"}, 6); }
}
void strikeAsk(State &s, int v) {
  if (v == 0) { s.facts.wage["mill"] += 6; like(s, {"amara", "davi"}, 10); like(s, {"yara"}, -12); like(s, {"themba", "palesa", "jonah"}, -2); }
  else if (v == 1) { strike(s, "amara", "mill", 7, "The weavers have walked out. The mill stands still.", "The weavers grumble and go back to work."); like(s, {"amara", "davi"}, -5); }
  else { like(s, {"amara", "davi"}, -16); like(s, {"themba", "palesa", "jonah", "rosa"}, -5); like(s, {"yara"}, 8); }
}
void kilnpay(State &s, int v) {
  if (v == 0) { s.facts.wage["kiln"] += 6; like(s, {"themba", "palesa"}, 10); like(s, {"yara"}, -5); }
  else if (v == 1) { strike(s, "themba", "kiln", 8, "The brickmakers have walked out. No bricks leave the hill.", "The brickmakers go back to work, for now."); like(s, {"themba", "palesa"}, -5); }
  else { pay(s, "state", "themba", 3200, "Public works"); pay(s, "state", "palesa", 2400, "Public works"); like(s, {"themba", "palesa"}, 5); }
}
void owner(State &s, int v) {
  if (v == 0) { s.relief = true; like(s, {"yara"}, 16); like(s, {"themba", "amara", "tomas", "karel", "rosa", "nandi"}, -5); }
  else if (v == 1) {
    if (next(s.rng) < 0.55) {
      s.mill.cap = 56;
      s.mill.jobs = std::min(s.mill.jobs, 56.0);
      say(s, "Yara Belmonte has shipped a third of the looms to Maluwa. 26 jobs are gone for good.", "bad", "yara");
    } else say(s, "Yara Belmonte stays, for now.", "note", "yara");
    like(s, {"yara"}, -10);
  } else { pay(s, "state", "yara", 16000, "Share of the mill"); s.stake = true; like(s, {"yara"}, -6); like(s, {"amara", "davi"}, 5); }
}
void dump(State &s, int v) {
  Economy &e = s.eco;
  s.facts.dump = 60;
  if (v == 0) {
    rule(s, "tariff") = 70;
    const auto broken = std::stable_partition(e.deals.begin(), e.deals.end(), [](const Deal &d) { return !(d.cap && feels(d.who) == "tariff"); });
    const bool any = broken != e.deals.end();
    for (auto d = broken; d != e.deals.end(); ++d) trust(s, d->who, -28);
    e.deals.erase(broken, e.deals.end());
    e.promised.reset();
    trust(s, "maluwa", -12);
    if (any) say(s, "The tariff is back, and the deal with Maluwa is broken.", "bad");
  } else if (v == 1) { e.aid = 60; like(s, {"amara", "davi", "yara"}, 6); like(s, {"ines"}, -3); }
  else { like(s, {"amara", "davi"}, -9); like(s, {"ines", "tomas"}, 4); }
}
void wallAsk(State &s, int v) {
  if (v == 0) { rule(s, "tariff") = 30; trust(s, "maluwa", 10); return; }
  s.eco.shut["maluwa"] = 72;
  trust(s, "maluwa", -15);
  s.eco.quote.at("norrhaven") *= 1.25;
  say(s, "Maluwa closes its harbour to you. Norrhaven raises its timber price.", "bad");
}
void wave(State &s, int v) {
  const bool war = s.wave->k == "war";
  s.wave->gate = v == 0 ? "open" : v == 1 ? "room" : "shut";
  if (v == 0) { like(s, {"nandi", "rosa"}, 5); like(s, {"tomas", "karel"}, -3); if (war) trust(s, "umbeya", 15); }
  else if (v == 1) like(s, {"nandi"}, 1);
  else { like(s, {"nandi", "rosa", "jonah"}, war ? -9 : -4); like(s, {"tomas"}, 3); if (war) trust(s, "umbeya", -15); }
}
/** Only games saved before the waves still meet this one */
void boats(State &s, int v) {
  if (v == 0) {
    for (const char *id : {"palesa", "karel", "jonah", "amara"}) arrive(s, s.group(id), 6);
    like(s, {"tomas", "karel"}, -5);
    like(s, {"nandi", "rosa"}, 6);
    trust(s, "umbeya", 15);
  } else if (v == 1) { arrive(s, s.group("jonah"), 8); pay(s, "state", "jonah", 3500, "Help for newcomers"); like(s, {"nandi"}, 2); }
  else { like(s, {"nandi", "rosa", "jonah"}, -9); like(s, {"tomas"}, 3); trust(s, "umbeya", -15); }
}
void floodAsk(State &s, int v) {
  if (v == 0) pay(s, "state", "build", 4500, "Flood");
  s.eco.todo = Json::object();
  s.eco.hadTodo = true;
  s.eco.todo["id"] = "flood";
  s.eco.todo["w"] = s.week + 5;
  s.eco.todo["part"] = v == 0 ? 0.4 : 1;
}
void drought(State &s, int v) {
  s.facts.drought = 44;
  if (v == 0) {
    pay(s, "state", "abroad", 9000, "Emergency grain");
    make(s, "food", 1400);
    s.facts.priceFood = std::min(s.facts.priceFood, 9.0);
    like(s, {"baraka"}, -4);
  } else if (v == 1) { pay(s, "state", "baraka", 5000, "Help for farmers"); like(s, {"baraka"}, 8); }
  else { like(s, {"baraka"}, -10); like(s, {"tomas"}, -5); }
}
void fever(State &s, int v) {
  Facts &f = s.facts;
  if (v == 0) { f.quarantine = 7; f.fever = 7; lose(s, jsRound(4 * (1.1 - covered(s)))); like(s, {"jonah", "ines"}, -8); }
  else if (v == 1) {
    pay(s, "state", "nandi", 4000, "Fever");
    pay(s, "state", "abroad", 5000, "Fever");
    f.fever = 9;
    lose(s, jsRound(7 * (1.1 - covered(s))));
    like(s, {"nandi"}, 8);
  } else {
    f.fever = 18;
    const int n = lose(s, jsRound(26 * (1.15 - covered(s))));
    like(s, {}, -7 * (1.3 - covered(s)));
    say(s, "The fever took " + std::to_string(n) + " households before it burned out.", "bad", "nandi");
  }
}
void unpaid(State &s, int v) {
  Economy &e = s.eco;
  e.missed = 0;
  if (v < 2) for (auto &l : e.loans) l.raw["due"] = 0;
  if (v == 0) {
    s.pledged = true;
    for (auto &l : e.loans) l.left = jsRound(l.left * 0.6);
    like(s, {"jonah"}, -14);
    like(s, {}, -3);
  } else if (v == 1) {
    rule(s, "pension") = std::min(rule(s, "pension"), 60.0);
    rule(s, "dole") = std::min(rule(s, "dole"), 30.0);
    rule(s, "tax") = std::max(rule(s, "tax"), 26.0);
    like(s, {}, -6);
    like(s, {"tomas"}, -8);
  } else {
    if (std::any_of(e.loans.begin(), e.loans.end(), [](const Loan &l) { return l.who == "bonds"; })) like(s, {}, -14);
    e.loans.clear();
    e.credit = 5;
    e.frozen = 192;
    for (const auto &p : partners()) trust(s, p.id, -18);
  }
}
void closing(State &s, int v) {
  if (v == 2) return;
  const std::string k = s.eco.asks.word("firm");
  const auto f = std::find_if(s.firms.begin(), s.firms.end(), [&](const Firm &x) { return x.k == k; });
  if (f == s.firms.end()) return;
  const double cost = v == 0 || f->stake ? 6000 : 12000;
  pay(s, "state", k, cost, v == 0 || f->stake ? "Help for industry" : "Share of industry");
  f->cushion = cost;
  f->low = 0;
  f->leaves = 0;
  if (v == 0) f->free = s.week + 96;
  f->mood = std::max(f->mood.value_or(0), v == 0 ? 40.0 : 45.0);
  f->sad = false;
  if (v == 0) { like(s, {"karel", "palesa"}, 2); return; }
  f->stake = true;
  like(s, {"yara"}, -4);
  like(s, {"karel", "palesa", "jonah"}, 3);
}
void war(State &s, int v) {
  const std::string at = s.eco.asks.word("warAt");
  s.eco.shut[at] = v == 0 ? 14 : 56;
  if (v) return;
  pay(s, "state", "abroad", 7000, "Help for a partner");
  trust(s, at, 30);
  s.eco.depend.at(at) = 0;
}

/** The miners abroad stop work. Ships at sea still arrive, and a full store helps over the rest. */
void pitsAsk(State &s, int v) {
  s.facts.pits = PITS;
  if (v == 0) {
    const double n = std::max(20.0, std::ceil(coalNeed(s) * 8));
    pay(s, "state", "abroad", n * 5, "Coal for electric power");
    s.eco.orders.push_back({"coal", static_cast<int>(n), s.week + static_cast<int>(SEA)});
  } else if (v == 1) { rule(s, "first") = 1; like(s, {"yara", "davi"}, -4); like(s, {"tomas", "rosa"}, 2); }
}

struct Question {
  const char *id;
  int options, gap, harsh;             // gap: weeks until it can come again. harsh: the answer that leaves people alone, or -1
  void (*answer)(State &, int);
  char side;                           // 'p' and 'm': only there. ' ': the capitalist side. 'b': both. '-': something else brings it up
  bool (*can)(const State &);
  double (*weight)(const State &);
};
const Question QUESTIONS[] = {
    {"breadline", 3, 90, 2, breadline, 'p', [](const State &s) { return s.week > 40 && s.facts.queueFood > 0.13; }, [](const State &s) { return 3 + s.facts.queueFood * 10; }},
    {"books", 3, 100, 2, books, 'p', [](const State &s) { return s.week > 50 && !liar(s).empty(); }, [](const State &) { return 3.0; }},
    {"more", 3, 130, -1, more, 'p', [](const State &s) { return s.week > 60 && s.facts.target.at("mill") <= 110 && !s.facts.reformed("councils"); }, [](const State &) { return 2.0; }},
    {"nephew", 3, 140, -1, nephew, 'p', [](const State &s) { return s.week > 45; }, [](const State &) { return 2.0; }},
    {"border", 3, 130, -1, borderAsk, 'p', [](const State &s) { return s.week > 70 && !s.facts.closed && s.facts.rivalLife > approval(s) - 6; }, [](const State &) { return 3.0; }},
    {"quay", 3, 110, -1, quay, 'p', [](const State &s) { return s.week > 60 && s.planned->black > 0.16 && !s.facts.reformed("shops"); }, [](const State &s) { return 2 + s.planned->black * 8; }},
    {"bankrun", 3, 0, 2, answerBankRun, '-', nullptr, nullptr},
    {"gift", 3, 90, -1, answerGift, 'm', [](const State &s) { return s.eco.suit && s.eco.suit->w - s.week > 4; }, [](const State &) { return 9.0; }},
    {"strike", 3, 110, 2, strikeAsk, ' ', [](const State &s) { const Group &g = s.group("amara"); return s.week > 60 && !s.facts.strike && g.out < g.n * 0.15; }, [](const State &s) { return 2.0 + (s.facts.priceCloth > 9 ? 1 : 0) + (s.facts.priceFood > 9 ? 2 : 0); }},
    {"kilnpay", 3, 130, -1, kilnpay, ' ', [](const State &s) { return s.week > 90 && s.facts.linked() && !s.facts.strike && s.kilnJobs > 70; }, [](const State &) { return 2.0; }},
    {"owner", 3, 120, -1, owner, ' ', [](const State &s) { return s.week > 70 && !s.relief && !s.stake && s.mill.cap > 60; }, [](const State &s) { return 1.0 + (s.facts.rule("tax") > 20 ? 2 : 0) + (s.mill.level != 0 ? 1 : 0) + (s.facts.wage.at("mill") > 48 ? 1 : 0); }},
    {"dump", 3, 110, 2, dump, ' ', [](const State &s) { return s.week > 80 && s.facts.rule("tariff") <= 30 && !shut(s, "maluwa") && s.mill.jobs > 30; }, [](const State &s) { return s.facts.rule("tariff") <= 15 ? 7.0 : 4.0; }},
    {"wall", 2, 110, -1, wallAsk, ' ', [](const State &s) { return s.week > 60 && s.facts.rule("tariff") >= 45 && !shut(s, "maluwa"); }, [](const State &s) { return 3.0 + (s.facts.rule("tariff") > 60 ? 2 : 0); }},
    {"wave", 3, 0, 2, wave, '-', nullptr, nullptr},
    {"boats", 3, 150, 2, boats, '-', nullptr, nullptr},
    {"flood", 2, 0, 1, floodAsk, '-', nullptr, nullptr},
    {"drought", 3, 0, 2, drought, '-', nullptr, nullptr},
    {"fever", 3, 0, 2, fever, '-', nullptr, nullptr},
    {"default", 3, 0, 2, unpaid, '-', nullptr, nullptr},
    {"closing", 3, 0, -1, closing, '-', nullptr, nullptr},
    {"war", 2, 0, -1, war, '-', nullptr, nullptr},
    {"pits", 3, 336, -1, pitsAsk, 'b', [](const State &s) { return s.week > 100 && s.facts.power > 0 && s.facts.pits == 0; }, [](const State &) { return 2.0; }},
};
const char *const COAST[] = {"more", "quay", "strike", "owner", "dump", "wall", "boats"}; // about looms, cloth and ships, which an inland town does not have
const Question *find(const std::string &id) { for (const auto &q : QUESTIONS) if (id == q.id) return &q; return nullptr; }

/** Partners change their minds, prices drift, and dependence fades while you buy elsewhere */
void partnersChange(State &s) {
  Economy &e = s.eco;
  for (const auto &p : partners()) {
    double &q = e.quote.at(p.id);
    q = clamp(q * (0.86 + next(s.rng) * 0.3), 0.75, 1.5);
    if (!dealWith(s, p.id)) e.depend.at(p.id) = std::max(0.0, e.depend.at(p.id) - 1);
    if (!(s.week > 60 && next(s.rng) < 0.3)) continue;
    std::string &now = e.wants.at(p.id);
    std::vector<std::string> list;
    for (const std::string w : p.wants) if (!w.empty() && w != now && !(w == "access" && s.plan())) list.push_back(w);
    const double x = next(s.rng);
    if (!list.empty()) now = list[floorInt(x * list.size())];
    if (!shut(s, p.id)) say(s, std::string(p.name) + " has changed course. " + wantText(p.id, now));
  }
}
/** The rival port signs the partners you leave alone, and draws families when life there is better */
void rival(State &s) {
  Economy &e = s.eco;
  double &life = s.facts.rivalLife;
  for (auto t = e.taken.begin(); t != e.taken.end();) t = --t->second <= 0 ? e.taken.erase(t) : std::next(t);
  if (s.week % 12 == 0) life = clamp(life + 0.55 + (next(s.rng) - 0.5) * 3 + static_cast<double>(e.taken.size()) * 0.25, 30, 68);
  if (s.week > 40 && s.week % 20 == 0) {
    std::vector<const Partner *> open;
    for (const auto &p : partners()) if (!taken(s, p.id) && !shut(s, p.id) && !dealWith(s, p.id)) open.push_back(&p);
    if (!open.empty() && next(s.rng) < 0.6) {
      const Partner &p = *open[floorInt(next(s.rng) * open.size())];
      e.taken[p.id] = 56;
      say(s, std::string("Port Varra has signed a deal with ") + p.name + ". It will be harder for you to win them.", "bad");
    }
  }
  if (s.week % 6 || !(life > approval(s) + 4) || s.facts.closed) return;
  Group *g = nullptr;
  for (auto &x : s.groups) {
    const Profile &p = profile(x.id);
    if (x.n > 14 && !p.is("pension") && !p.owner() && x.n - x.out - x.moved > 0 && (!g || x.trust < g->trust || (x.trust == g->trust && x.id < g->id))) g = &x;
  }
  if (!g) return;
  leave(s, *g);
  tell(s, "rival", "Families are moving to Port Varra. They say life is better there.", "bad", g->id, 60);
}
void warnings(State &s) {
  const int lead = paceOf(s).lead;
  for (const auto &[id, w] : s.fate) {
    if (w - s.week != lead) continue;
    if (id == "flood" && !s.facts.dredged) say(s, "Jonah Reef: \"The river stands higher every week. I have seen this before.\"", "bad", "jonah");
    if (id == "drought") say(s, "Baraka Mosi: \"No rain for a month. The ground is cracking.\"", "bad", "baraka");
    if (id == "fever") say(s, "Nandi Marule: \"Three sailors with the same fever this week. We need more beds.\"", "bad", "nandi");
  }
}
/** Something that was drawn for this term. True: nothing else happens this week. */
bool strikes(State &s) {
  const auto e = std::find_if(s.fate.begin(), s.fate.end(), [&](const auto &x) { return s.week >= x.second; });
  if (e == s.fate.end()) return false;
  const std::string id = e->first;
  s.fate.erase(e);
  if (id == "flood" && s.facts.dredged) {
    say(s, "High water passed the town. The dredged river took it all.", "good");
    return true;
  }
  if (id == "war") {
    const Deal *d = nullptr;
    for (const auto &x : s.eco.deals) if (!d || x.size * x.price > d->size * d->price) d = &x;
    if (!d) return true;
    s.eco.asks["warAt"] = d->who;
  }
  ask(s, id);
  return true;
}
} // namespace

int answers(const std::string &id) { const Question *q = find(id); return q ? q->options : 0; }
int harshAnswer(const std::string &id) { const Question *q = find(id); return q ? q->harsh : -1; }
void answer(State &s, int v) {
  const Question &q = *find(s.eco.ask.at("id").text());
  s.eco.ask = Json();
  if (q.gap) s.eco.asks[q.id] = s.week + q.gap;
  q.answer(s, v);
  if (q.harsh != v || ++s.hard < 2) return;
  like(s, {}, -3 * (s.hard - 1));
  say(s, "Rosa Quill: \"That is " + std::to_string(s.hard) + " times now that we were left alone. People are counting.\"", "bad", "rosa");
}
void drawFate(State &s) {
  std::vector<std::string> list = {"flood", "drought", "fever", "war"};
  if (s.pace == "stormy") list.insert(list.end(), {"flood", "drought"});
  if (s.pace == "calm") list.erase(list.begin() + 1 + floorInt(next(s.rng) * 3));
  for (size_t i = list.size() - 1; i; i--) std::swap(list[i], list[floorInt(next(s.rng) * (i + 1))]);
  const double from = (s.term - 1) * TERM + 64, slice = (TERM - 64 - 24) / static_cast<double>(list.size());
  s.fate.clear();
  for (size_t i = 0; i < list.size(); i++) s.fate.emplace_back(list[i], floorInt(from + slice * (i + 0.15 + next(s.rng) * 0.7)));
}
void events(State &s) {
  Economy &e = s.eco;
  develop(s);
  if (!e.ask.isNull() && s.week - e.ask.at("w").integer() > 3) answer(s, answers(e.ask.at("id").text()) - 1); // silence is also an answer
  if (!e.todo.isNull() && s.week >= e.todo.at("w").integer()) {
    if (e.todo.word("id") == "flood") flood(s, e.todo.at("part").number());
    e.todo = Json();
  }
  if (s.week % 24 == 0) partnersChange(s);
  if (!s.plan() && !inland(s) && s.week % 100 == 0 && s.mill.level < std::min(6.0, s.week / 100.0)) say(s, "Davi Santor: \"Foreign mills run newer looms than ours. Every year we fall further behind.\"", "bad", "davi");
  warnings(s);
  rival(s);
  if (e.missed >= 10 && e.ask.isNull() && !e.loans.empty()) { ask(s, "default"); return; }
  const Pace pace = paceOf(s);
  if (!e.ask.isNull() || !e.todo.isNull() || s.week - e.lastAsk < pace.quiet) return;
  if (strikes(s)) return;
  if (s.week < s.nextAsk || std::any_of(s.fate.begin(), s.fate.end(), [&](const auto &x) { return x.second - s.week < pace.quiet; })) return;
  std::vector<std::pair<const Question *, double>> list;
  double all = 0;
  for (const auto &q : QUESTIONS) {
    if (q.side != 'b' && !(s.plan() ? q.side == 'p' : q.side == 'm' || q.side == ' ')) continue;
    if (const Json *again = e.asks.find(q.id); again && again->type == Json::Type::Number && again->num > s.week) continue;
    if (inland(s) && std::any_of(std::begin(COAST), std::end(COAST), [&](const char *x) { return std::string(x) == q.id; })) continue;
    if (!q.can(s)) continue;
    list.emplace_back(&q, q.weight(s));
    all += list.back().second;
  }
  s.nextAsk = s.week + pace.gap + floorInt(next(s.rng) * 10);
  if (list.empty()) return;
  double x = next(s.rng) * all;
  const Question *hit = list[0].first;
  for (const auto &l : list) if ((x -= l.second) <= 0) { hit = l.first; break; }
  if (std::string(hit->id) == "books") e.asks["firm"] = liar(s);
  ask(s, hit->id);
}
} // namespace commcap
