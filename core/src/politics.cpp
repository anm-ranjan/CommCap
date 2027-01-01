#include "politics.hpp"
#include "govern.hpp"
#include "learning.hpp"
#include "needs.hpp"
#include "people.hpp"
#include "who.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr int VOW = 48, VOWS = 2, PLANKS = 3, DAYS = 4, RECALL_AFTER = 144, RECALL_NEED = 65, RECALL_BEFORE = 48;
const std::array<const char *, NEEDS> SLOGAN = {
    "Everybody deserves a front door of their own.", "Honest work has to be worth it again.", "Nobody should have to count coins at the counter.",
    "Nobody should wait for a doctor until it is too late.", "These children need a school, not a speech.", "People lose hours every week just getting across this town.",
    "This town hall has stopped listening.", "People need more than work and sleep.", "Other towns move with the times. Ours still washes by hand."};
// Which building answers which need
const std::array<std::vector<std::string>, NEEDS> HELPS = {{{"flats", "camp"}, {"vocational", "looms", "bridge"}, {"looms"}, {"clinic", "ward"}, {"school", "vocational", "bridge"}, {"bridge", "ferry", "tram", "tramline", "roads"}, {"hall"}, {"park", "clean"}, {"power", "turbines", "streets"}}};

/** People with little schooling are easier to persuade */
double swayed(const State &s) { return 1.5 - 0.7 * basic(s); }
Group *find(State &s, const std::string &id) {
  for (auto &g : s.groups) if (g.id == id) return &g;
  return nullptr;
}
Group &group(State &s, const std::string &id) {
  if (Group *g = find(s, id)) return *g;
  throw std::runtime_error("unknown group: " + id);
}
int needOf(const std::string &k) {
  for (int i = 0; i < NEEDS; i++) if (k == NEED_NAMES[i]) return i;
  return -1;
}
double value(State &s, const std::string &id, int k) { return needs(s, group(s, id), false).list[k].value; }
/** How far a need has to improve before a subject or a promise counts as dealt with */
double goal(double v) { return clamp(v + 12, 40, 85); }
bool same(const Subject &a, const std::string &id, const std::string &k) { return a.id == id && a.k == k; }
bool promisedByFoe(const State &s, const std::string &id, const std::string &k) {
  return std::any_of(s.foe.said.begin(), s.foe.said.end(), [&](const Subject &x) { return same(x, id, k); });
}
bool vowed(const State &s, const std::string &id) {
  return std::any_of(s.foe.vows.begin(), s.foe.vows.end(), [&](const Vow &x) { return x.id == id; });
}
Snapshot snapshot(State &s) {
  Snapshot x;
  for (const auto &g : s.groups) x.trust[g.id] = g.trust;
  const auto all = allNeeds(s, false);
  for (size_t i = 0; i < all.size(); i++) for (int k = 0; k < NEEDS; k++) x.v[s.groups[i].id][NEED_NAMES[k]] = jsRound(all[i].list[k].value);
  x.approval = approval(s);
  return x;
}

/** The large group with the great need that promises the opponent most */
std::optional<Focus> choose(State &s) {
  std::optional<Focus> best;
  double most = 0;
  const auto &last = s.foe.last;
  const auto all = allNeeds(s);
  for (size_t i = 0; i < all.size(); i++) {
    const Group &g = s.groups[i];
    const Feelings &f = all[i];
    std::vector<int> order = worst(f);
    if (order.size() > 2) order.resize(2);
    for (const int k : order) {
      const NeedState &n = f.list[k];
      if (n.value >= 70 || (last && last->id == g.id && last->k == NEED_NAMES[k])) continue;
      const double x = n.pain * g.n;
      if (best && (x < most || (x == most && g.id >= best->id))) continue;
      most = x;
      best = Focus{g.id, NEED_NAMES[k], n.parts.front().why, jsRound(n.value), 0};
    }
  }
  return best;
}

void campaign(State &s) {
  Foe &f = s.foe;
  const std::string me = opponent(s);
  const double loud = TERM * s.term - s.week <= YEAR ? 1.4 : 1;
  if (f.focus) {
    const Focus c = *f.focus;
    if (value(s, c.id, needOf(c.k)) >= goal(c.v)) {
      Group &g = group(s, c.id);
      f.pull[c.id] *= 0.4;
      sway(s, g, 2);
      say(s, me + " has lost a subject. " + fullName(c.id) + " says you dealt with it yourself.", "good", c.id);
      f.last = c;
      f.focus.reset();
      f.rest = s.week + 12;
    } else if (s.week - c.since >= YEAR) {
      f.last = c;
      f.focus.reset();
    }
  }
  if (!f.focus && s.week >= f.rest) {
    if (auto c = choose(s)) {
      c->since = s.week;
      f.focus = c;
      f.said.erase(std::remove_if(f.said.begin(), f.said.end(), [&](const Subject &x) { return same(x, c->id, c->k); }), f.said.end());
      f.said.push_back({c->id, c->k});
      if (f.said.size() > 3) f.said.erase(f.said.begin(), f.said.end() - 3);
      say(s, me + " spoke to " + fullName(c->id) + "'s neighbours: \"" + SLOGAN[needOf(c->k)] + "\"", "bad", c->id);
    }
  }
  const double quiet = s.week < f.quiet ? 0.5 : 1;
  const auto all = f.focus ? allNeeds(s, false) : std::vector<Feelings>{};
  for (size_t i = 0; i < s.groups.size(); i++) {
    const Group &g = s.groups[i];
    double to = 0;
    if (f.focus) {
      const double v = all[i].list[needOf(f.focus->k)].value;
      to = g.id == f.focus->id ? clamp((85 - v) * 0.45, 0, 22) : clamp((72 - v) * 0.28, 0, 13);
    }
    if (vowed(s, g.id)) to *= std::min(0.9, 0.4 + 0.2 * f.broken);
    to *= quiet * loud * swayed(s);
    double &pull = f.pull[g.id];
    pull += (to - pull) * (to > pull ? 0.22 : 0.1);
  }
  if (s.plan()) {
    const double to = f.k == "hard" ? 0.8 * static_cast<double>(s.facts.reforms.size()) + (52 - s.party) * 0.2 : s.facts.rule("perks") * 0.04 + (s.facts.closed ? 4 : 0) + (52 - s.party) * 0.2;
    f.inner += (clamp(to, 0, 10) * quiet * loud - f.inner) * 0.15;
  }
}

/** Promises of the government that are kept, or that have run out */
void promises(State &s) {
  Foe &f = s.foe;
  const std::vector<Vow> due = f.vows;
  const auto drop = [&](const Vow &w) { // a group never has two promises
    f.vows.erase(std::remove_if(f.vows.begin(), f.vows.end(), [&](const Vow &x) { return x.id == w.id; }), f.vows.end());
  };
  for (const auto &w : due) {
    if (!w.by || *w.by == 0) continue;
    const double v = value(s, w.id, needOf(w.k));
    Group &g = group(s, w.id);
    if (v >= goal(*w.v)) {
      drop(w);
      sway(s, g, 3);
      f.pull[w.id] *= 0.5;
      f.broken = std::max(0, f.broken - 1);
      say(s, "You kept your promise. " + fullName(w.id) + " tells everybody.", "good", w.id);
    } else if (s.week >= *w.by) {
      drop(w);
      sway(s, g, -8);
      f.pull[w.id] += 6;
      f.broken++;
      say(s, "You promised, and nothing came of it. " + fullName(w.id) + " will not forget that.", "bad", w.id);
    }
  }
}

std::optional<std::string> vow(State &s, const Action &a) {
  Foe &f = s.foe;
  const int k = needOf(a.k);
  if (f.power) return "In opposition, promises go into your programme.";
  if (!find(s, a.id) || k < 0) return "Unknown promise.";
  if (vowed(s, a.id)) return "This group already has a promise from you.";
  if (f.vows.size() >= VOWS) return "Nobody believes more than " + std::to_string(VOWS) + " promises at once.";
  const double v = jsRound(value(s, a.id, k));
  if (v >= 80) return "They already have this.";
  f.vows.push_back({a.id, a.k, v, s.week + VOW});
  f.pull[a.id] *= std::min(1.0, 0.6 + 0.2 * f.broken);
  say(s, "You promised " + fullName(a.id) + " an answer within a year.", "note", a.id);
  return {};
}
std::optional<std::string> debate(State &s) {
  Foe &f = s.foe;
  if (f.power) return "You are in opposition. Go and see people, or expose a failure.";
  if (!f.focus) return opponent(s) + " has no subject now.";
  if (s.week - f.debated < 40) return "The last debate is still fresh. Wait " + std::to_string(-floorInt(-(40 - s.week + f.debated) / 4.0)) + " more months.";
  int w = 0;
  for (const auto &x : debateFacts(s)) w += x.w;
  if (!w) return "You have nothing to show on this subject yet.";
  const double cut = std::min(0.6, w * 0.14);
  for (auto &p : f.pull) p.second *= 1 - cut;
  f.inner *= 1 - cut;
  f.debated = s.week;
  f.quiet = s.week + 24;
  say(s, "You answered " + opponent(s) + " in public, with facts. Support for the other side fell.", "good");
  return {};
}
/** A day on the road in opposition: visit, expose or plank */
std::optional<std::string> travel(State &s, const Action &a) {
  Foe &f = s.foe;
  if (!f.power) return "You govern. This is what an opposition does.";
  const bool party = a.t == "visit" && a.id == "party" && s.plan();
  Group *g = find(s, a.id);
  if (!party && !g) return "Unknown group.";
  if (s.week < f.busy) return "You are on the road for " + std::to_string(f.busy - s.week) + " more " + (f.busy - s.week == 1 ? "week" : "weeks") + ".";
  const auto win = [&](const std::string &id, double x) {
    double &p = f.pull[id];
    p = std::min(20.0, p + x * swayed(s) * (1 - p / 24));
  };
  const int k = needOf(a.k);
  if (party) f.inner = std::min(14.0, f.inner + 4);
  else if (a.t == "visit") win(a.id, 4 + clamp((60 - g->trust) / 8, 0, 4));
  else if (a.t == "expose") {
    const auto list = failures(s);
    const auto x = std::find_if(list.begin(), list.end(), [&](const Failure &y) { return y.id == a.id && y.k == k; });
    if (x == list.end()) return "There is no failure here that you could prove.";
    f.told[a.id + a.k] = s.week;
    sway(s, *g, -3);
    for (const auto &h : s.groups) {
      const double was = f.then.v[h.id][a.k];
      if (h.id == a.id) win(h.id, x->w);
      else if (value(s, h.id, k) <= was - 4) win(h.id, x->w / 2.0);
    }
    say(s, "You showed everybody what " + fullName(a.id) + "'s neighbours were promised, and what they got.", "good", a.id);
  } else {
    if (k < 0) return "Unknown promise.";
    if (f.vows.size() >= PLANKS) return "A programme with more than " + std::to_string(PLANKS) + " promises convinces nobody.";
    if (vowed(s, a.id)) return "This group is already in your programme.";
    if (value(s, a.id, k) >= 80) return "They already have this.";
    f.vows.push_back({a.id, a.k, {}, {}});
    win(a.id, std::max(2, 8 - 2 * f.broken));
  }
  f.busy = s.week + DAYS;
  return {};
}
} // namespace

std::string opponent(const State &s) {
  const std::string &k = s.foe.k;
  return k == "cutter" ? "Corin Ashby" : k == "spender" ? "Edda Marlow" : k == "hard" ? "Bruno Tarn" : k == "reform" ? "Selma Idris" : throw std::runtime_error("unknown opponent: " + k);
}
Pace paceOf(const State &s) { return s.pace == "calm" ? Pace{32, 26, 44} : s.pace == "stormy" ? Pace{12, 5, 18} : Pace{24, 16, 30}; }
void ask(State &s, const std::string &id) {
  s.eco.ask = Json::object();
  s.eco.ask["id"] = id;
  s.eco.ask["w"] = s.week;
  s.eco.lastAsk = s.week;
}
bool asked(const State &s, const std::string &id) { return !s.eco.ask.isNull() && s.eco.ask.at("id").text() == id; }

double share(const State &s, const Group &g) {
  const auto p = s.foe.pull.find(g.id);
  const double pull = p == s.foe.pull.end() ? 0 : p->second;
  const auto keeps = [&](double trust) { return clamp((trust - pull - 22) / 56, 0, 1); };
  if (!s.houses) return keeps(g.trust);
  double all = 0;
  int n = 0;
  for (const auto &h : s.houses->list) if (h.group == g.id) all += keeps(h.trust), n++;
  return n ? all / n : 0;
}
double approval(const State &s) {
  double t = 0;
  for (const auto &g : s.groups) t += g.trust * g.n;
  return t / population(s);
}
double support(const State &s) {
  double t = 0;
  for (const auto &g : s.groups) t += share(s, g) * g.n;
  return t;
}
int streets(const State &s) {
  double t = support(s), n = population(s);
  if (s.local && s.local->voters.n > 0) t += s.local->voters.support, n += s.local->voters.n; // two towns vote together
  return roundInt((t / n) * 100);
}
int backing(const State &s) { return s.plan() ? roundInt(0.6 * streets(s) + 0.4 * clamp((s.party - s.foe.inner - 25) * 2, 0, 100)) : streets(s); }
int votes(const State &s) { return s.foe.power ? 100 - backing(s) : backing(s); }

std::vector<Fact> debateFacts(State &s) {
  const Foe &f = s.foe;
  std::vector<Fact> out;
  if (!f.focus) return out;
  const Focus &c = *f.focus;
  const int k = needOf(c.k);
  const auto &help = HELPS[k];
  if (std::any_of(s.projects.begin(), s.projects.end(), [&](const Project &p) { return std::find(help.begin(), help.end(), p.plan) != help.end(); })) out.push_back({"building", 2, {}, {}});
  const double v = value(s, c.id, k);
  if (v >= c.v + 4) out.push_back({"better", 2, c.v, jsRound(v)});
  const auto was = f.then.trust.find(c.id);
  if (group(s, c.id).trust >= (was == f.then.trust.end() ? 50 : was->second) + 5) out.push_back({"trust", 1, {}, {}});
  if (f.record && f.record->to < f.record->from) out.push_back({"record", 2, f.record->from, f.record->to});
  return out;
}
std::vector<Failure> failures(State &s) {
  const Foe &f = s.foe;
  std::vector<Failure> out;
  if (!f.power) return out;
  const auto all = allNeeds(s, false);
  for (size_t i = 0; i < all.size(); i++) {
    const Group &g = s.groups[i];
    const auto old = f.then.v.find(g.id);
    if (old == f.then.v.end()) continue;
    const Feelings &now = all[i];
    for (int k = 0; k < NEEDS; k++) {
      const std::string key = NEED_NAMES[k];
      const auto was = old->second.find(key), told = f.told.find(g.id + key);
      if (was == old->second.end() || (told != f.told.end() && told->second != 0)) continue;
      const bool said = promisedByFoe(s, g.id, key);
      if (k == More && !said) continue; // new wishes come with the years, whoever governs
      const double v = now.list[k].value;
      const bool vow = s.week - f.since >= 96 && v < 70 && v < was->second + 10 && said;
      if (vow || v <= was->second - 8) out.push_back({g.id, static_cast<Need>(k), was->second, jsRound(v), vow, vow ? 9 : 6});
    }
  }
  const auto size = [&](const Failure &x) { return x.w * group(s, x.id).n; };
  std::stable_sort(out.begin(), out.end(), [&](const Failure &a, const Failure &b) {
    const int p = size(a), q = size(b);
    return p != q ? p > q : a.id + NEED_NAMES[a.k] < b.id + NEED_NAMES[b.k];
  });
  return out;
}
std::optional<std::string> noRecall(const State &s) {
  const int wait = RECALL_AFTER - (s.week - s.foe.since);
  if (TERM * s.term - s.week <= RECALL_BEFORE) return "The regular vote is less than a year away.";
  if (wait > 0) return "A new government gets three years. That leaves " + std::to_string((wait + 3) / 4) + " months.";
  const int v = votes(s);
  if (v < RECALL_NEED) return "You need " + std::to_string(RECALL_NEED) + "% behind you, and you have " + std::to_string(v) + "%.";
  return {};
}

void politics(State &s) {
  if (s.week % 4) return;
  Foe &f = s.foe;
  promises(s);
  if (!f.power && s.week >= f.rest - 8) campaign(s);
  if (!f.power) return;
  for (auto &p : f.pull) p.second *= 0.96; // people forget visits slowly
  f.inner *= 0.96;
}

Answer actFoe(State &s, const Action &a) {
  if (a.t == "vow") return {true, vow(s, a)};
  if (a.t == "debate") return {true, debate(s)};
  if (a.t == "visit" || a.t == "expose" || a.t == "plank") return {true, travel(s, a)};
  if (a.t == "recall") {
    if (!s.foe.power) return {true, "You govern already."};
    if (const auto no = noRecall(s)) return {true, no};
    say(s, opponent(s) + " has lost the confidence of the town. You are back in office.", "good");
    change(s, false);
    return {};
  }
  if (s.foe.power) return {true, opponent(s) + " governs now. You can look at everything, and decide nothing until you are back."};
  return {false, {}};
}

/** People give a new government a chance, so trust moves halfway back to the middle */
void change(State &s, bool toFoe) {
  Foe &f = s.foe;
  if (f.power && !toFoe) f.record = Record{jsRound(f.then.approval), jsRound(approval(s)), jsRound((s.week - f.since) / 48.0)};
  f.power = toFoe;
  f.since = s.week;
  f.pull.clear();
  for (const auto &g : s.groups) f.pull[g.id] = 0;
  f.inner = 0;
  f.focus.reset();
  f.told.clear();
  f.done = Json::array();
  f.busy = s.week;
  f.quiet = 0;
  forgive(s);
  if (s.plan()) {
    s.party += (54 - s.party) * 0.6;
    s.over2 = 0;
  }
  f.then = snapshot(s);
  if (toFoe) {
    f.vows.clear();
    if (f.said.empty()) if (const auto c = choose(s)) f.said = {{c->id, c->k}};
    firstOrders(s);
    return;
  }
  // What you promised in opposition is now due
  for (auto &w : f.vows) {
    w.v = jsRound(value(s, w.id, needOf(w.k)));
    w.by = s.week + 2 * VOW;
  }
  f.rest = s.week + YEAR;
  f.said.clear();
}
bool handOver(State &s, bool won) {
  Foe &f = s.foe;
  if (won == !f.power) {
    // The same government goes on, and the campaign starts again
    if (!f.power) f.rest = std::max(f.rest, s.week + 24);
    f.then = snapshot(s);
    f.since = s.week;
    return false;
  }
  change(s, !won);
  return true;
}
} // namespace commcap
