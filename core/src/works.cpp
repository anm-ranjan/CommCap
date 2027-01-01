#include "works.hpp"
#include "electric.hpp"
#include "land.hpp"
#include "who.hpp"
#include "ledger.hpp"
#include "profile.hpp"
#include <algorithm>
#include <cctype>

namespace commcap {
namespace {
constexpr double LIMIT_DEBT = -8000, BRICK = 96;
constexpr double CENTRE_KNOWN = 24, CENTRE_STAFF = 90;
constexpr int CAMP_HOMES = 40, CAMP_WEEKS = 96;
constexpr Plan PLANS[] = {
    {"bridge", "Bridge over the river", 24000, 30, 100, 0, 36, false, true, 0},
    {"flats", "Flats", 13000, 32, 50, 0, 22, true, false, 2},
    {"clinic", "Clinic", 9000, 14, 30, 1, 20, true, false, 2},
    {"school", "Primary school", 7000, 16, 26, 0, 18, true, false, 2},
    {"vocational", "Vocational school", 10000, 18, 26, 2, 22, false, false, 0},
    {"hall", "Festival hall", 6500, 20, 24, 0, 18, false, false, 1},
    {"park", "Park", 3500, 8, 6, 0, 8, true, false, 2},
    {"looms", "New looms for the mill", 9000, 0, 0, 6, 14, false, true, 0},
    {"dredge", "Dredge the river", 8000, 10, 0, 1, 20, false, true, 0},
    {"ferry", "Second ferry", 2600, 8, 0, 0, 6, false, true, 0},
    {"roads", "Resurface the roads", 4200, 0, 16, 0, 8, false, true, 0},
    {"tram", "Tram line over the bridge", 15000, 24, 20, 3, 28, false, true, 0},
    {"clean", "Tall chimneys and drains", 4500, 4, 24, 0, 10, false, true, 0},
    {"power", "Power station", 14000, 10, 40, 3, 24, false, true, 0},
    {"turbines", "New turbines", 16000, 0, 10, 10, 20, false, true, 0},
    {"streets", "Paved streets", 12000, 0, 70, 1, 22, false, true, 0},
    {"camp", "Emergency homes", 4200, 18, 0, 0, 5, true, true, 0},
    {"centre", "Youth and family centre", 4000, 8, 4, 0, 10, true, true, 0},
    {"land", "New land", 8000, 10, 40, 0, 16, true, true, 0},
    {"tramline", "Tram line to new land", 3000, 10, 12, 1, 14, true, true, 0},
    {"ward", "Fever ward in the hall", 2400, 4, 0, 0, 4, false, true, 0},
};
constexpr Bid BIDS[] = {{"cheap", 0.85, 1, 0.5, 0.9}, {"solid", 1.05, 1, 1, 1}, {"foreign", 0.95, 1.6, 0.95, 0.25}, {"state", 0.75, 1, 0.9, 1}, {"own", 0.88, 0.8, 1, 1}};
std::string lower(std::string t) { for (auto &c : t) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c))); return t; }

/** Works that exist only once, or only while they are needed: why each cannot be started now */
std::optional<std::string> once(const State &s, const std::string &plan, const std::string &d) {
  const Facts &f = s.facts;
  const auto when = [](bool x, const char *why) { return x ? std::optional<std::string>(why) : std::nullopt; };
  if (plan == "bridge") return when(f.open, "The bridge already stands.");
  if (plan == "looms") return when(s.mill.level >= 6, "The looms are the newest there are.");
  if (plan == "dredge") return when(f.dredged, "The river is already deep enough.");
  if (plan == "ferry") return f.ferry2 ? "Two ferries already run." : when(f.linked(), "The bridge is open, so nobody needs another ferry.");
  if (plan == "roads") return when(f.roads >= 82 && f.roadShut == 0, "The roads are still in good order.");
  if (plan == "tram") return f.tram ? "The tram already runs." : !f.open ? "The tram needs the bridge first." : when(f.bridgeShut != 0, "The bridge has to be repaired first.");
  if (plan == "clean") return when(f.clean, "This is done.");
  if (plan == "power") return when(f.power >= FULL, "The building has its full size. New turbines give more power.");
  if (plan == "turbines") return f.power < FULL ? std::optional<std::string>("The station has to reach its full size first.") : when(f.turbines >= TURBINES, "The turbines are the best there are.");
  if (plan == "streets") return when(f.paved, "The streets are paved.");
  if (plan == "centre") { const auto c = f.centre.find(d); return when(c != f.centre.end() && c->second > 0, "This district has its centre."); }
  if (plan == "land") return landLeft(s, d) ? std::nullopt : std::optional<std::string>(landOpen(s, d) ? "This land is open already." : "There is no free land at the edge here.");
  if (plan == "tramline") {
    if (f.line(d)) return "The tram runs there already.";
    if (!landOpen(s, d)) return landLeft(s, d) ? "Nobody lives there yet. Open the new land first." : "There is no new land here.";
    return when(!f.tram, "It starts at the tram on the main road, so that one has to run first.");
  }
  if (plan == "camp") {
    const double left = f.camp.at(d);
    if (left > 0) return "Emergency homes already stand here, for " + whole(std::ceil(left / 4)) + " more months.";
    return {};
  }
  if (f.ward != 0) return "The ward is already open.";
  const int lead = s.pace == "calm" ? 32 : s.pace == "stormy" ? 12 : 24;
  const bool sign = std::any_of(s.fate.begin(), s.fate.end(), [&](const auto &e) { return e.first == "fever" && e.second - s.week <= lead; });
  const Json *asked = s.eco.ask.find("id");
  return when(f.fever == 0 && !sign && !(asked && asked->text() == "fever"), "Only needed when a fever is coming.");
}
bool underWay(const State &s, const Plan &plan, const std::string &d) {
  return std::any_of(s.projects.begin(), s.projects.end(), [&](const Project &p) { return p.plan == plan.id && (!plan.where || p.d == d); });
}
std::string news(const State &s, const Project &p, const Plan &plan, const Lot *l, bool up) {
  const std::string id = p.plan;
  if (id == "bridge") return "The bridge is open. Quarry Hill is ten minutes from the harbour.";
  if (id == "looms") return "The new looms are running. Each weaver makes far more cloth, so the mill may need fewer of them.";
  if (id == "dredge") return "The river is dredged. High water will pass the town.";
  if (id == "ferry") return "The second ferry is running, late evenings too.";
  if (id == "roads") return "The roads are smooth again.";
  if (id == "tram") return "The first tram rolls over the bridge. People can reach work anywhere in town.";
  if (id == "clean") return "The smoke rises over the roofs now, and the drains run clear.";
  if (id == "ward") return "The fever ward is ready. It can stay for a year.";
  if (id == "power") return s.facts.power > 1 ? "The power station has grown. More homes get electric light." : "The first electric lights are on. People stand in the street and look up.";
  if (id == "turbines") return "The new turbines are running. The power station gives more, and it burns more coal.";
  if (id == "streets") return "The streets are paved. The first cars honk at the carts.";
  if (id == "centre") return "The youth and family centre in " + districtName(p.d) + " is open, in rented rooms. It takes about half a year until people trust it.";
  if (id == "land") return "New land is open at the edge of " + districtName(p.d) + ". " + (s.plan() ? "The building firm puts up houses there as long as homes are short." : "Owners build there as long as homes are short. The further out, the lower the rent and the longer the way.");
  if (id == "tramline") return "The tram now runs to the new land in " + districtName(p.d) + ". " + (s.plan() ? "People there change at the main road." : "People there change at the main road. Rents there will rise a little, because the town is closer now.");
  if (id == "camp") return "Emergency homes stand in " + districtName(p.d) + ". They hold 40 families and last two years.";
  if (up && id == "park") return "The park in " + districtName(l->d) + " is larger now.";
  if (up) return "The " + lower(plan.name) + " in " + districtName(l->d) + (id == "flats" ? " have" : " has") + " a new floor.";
  const std::string d = districtName(p.d);
  return std::string(plan.name) + " finished in " + (d.empty() ? "town" : d) + ".";
}
void finish(State &s, const Project &p) {
  const Plan &plan = *findPlan(p.plan);
  const double q = findBid(p.bid)->quality;
  const Lot *l = s.lot(p.lot);
  const bool up = l && l->on;
  finished(s, plan, p.d, p.lot);
  if (p.plan == "bridge") s.facts.bridgeQuality = q, s.facts.bridgeCond = q < 0.8 ? 84 : 100;
  else if (l && q < 0.8) s.facts.thin++;
  say(s, news(s, p, plan, l, up), "good");
}
/** The next part has to be paid, and its materials must be in the yard. False: the site waits. */
bool payPart(State &s, Project &p, const Plan &plan, const Bid &bid) {
  const int part = p.paid;
  const double cost = p.parts.at(part);
  if (s.eco.money.at("state") - cost < LIMIT_DEBT || (!s.plan() && s.facts.broke)) { p.wait = "money"; return false; }
  const char *const goods[] = {"timber", "bricks", "machines"};
  const auto takes = [&](const char *g) { return std::floor((plan.needs(g) * (part + 1)) / 4) - std::floor((plan.needs(g) * part) / 4); };
  for (const char *g : goods) if (s.eco.goods.at(g) < takes(g)) { p.wait = g; return false; }
  for (const char *g : goods) {
    const double n = takes(g);
    if (n == 0) continue;
    use(s, g, n, p.lot >= 0 ? Spot(p.lot) : Spot("harbour"));
    if (std::string(g) == "bricks") pay(s, "state", "kiln", n * BRICK, "Public works");
  }
  const double home = jsRound(cost * bid.home);
  pay(s, "state", "build", home, "Public works");
  pay(s, "state", "abroad", cost - home, "Public works");
  p.paid++;
  if (p.bid == "own" && part < 3 && next(s.rng) < 0.3) {
    const double x = jsRound((p.parts[part + 1] * 0.22) / 100) * 100;
    p.parts[part + 1] += x;
    say(s, std::string(plan.name) + ": the town building crew needs " + thousands(x) + " more for the next part.", "bad");
  }
  return true;
}
} // namespace

const Plan *findPlan(const std::string &id) { for (const auto &p : PLANS) if (id == p.id) return &p; return nullptr; }
const Bid *findBid(const std::string &id) { for (const auto &b : BIDS) if (id == b.id) return &b; return nullptr; }
std::string districtName(const std::string &d) { return d == "harbour" ? "Harbour" : d == "old" ? "Old Town" : d == "quarry" ? "Quarry Hill" : ""; }

std::optional<Site> site(const State &s, const Plan &plan, const std::string &d) {
  if (plan.once) return once(s, plan.id, d) || underWay(s, plan, d) ? std::nullopt : std::optional<Site>(Site{});
  const Lot *best = nullptr;
  for (const auto &l : s.lots) {
    if (l.kind != plan.id || (plan.where && l.d != d)) continue;
    if (std::any_of(s.projects.begin(), s.projects.end(), [&](const Project &p) { return p.lot == l.id; })) continue;
    if (!l.on) return Site{l.id}; // free land first, and then the lowest building
    if (l.floors() < plan.grow && (!best || l.floors() < best->floors())) best = &l;
  }
  return best ? std::optional<Site>(Site{best->id}) : std::nullopt;
}
bool taller(const State &s, const Plan &plan, const std::string &d) {
  const auto x = site(s, plan, d);
  const Lot *l = x ? s.lot(x->lot) : nullptr;
  return l && l->on;
}
std::optional<std::string> block(const State &s, const Plan &plan, const std::string &d) {
  if (site(s, plan, d)) return {};
  if (plan.once) { const auto why = once(s, plan.id, d); return why ? why : std::optional<std::string>("Work on this is already under way."); }
  if (underWay(s, plan, d)) return "Work on this is already under way here.";
  if (!plan.grow) return "This is already built.";
  return std::string("The land is full, and the buildings cannot grow any taller.") + (plan.where ? " Another district can still help." : "");
}
double price(const State &s, const Plan &plan, const Bid &bid, const std::string &d) { return jsRound((plan.cost * bid.cost * (taller(s, plan, d) ? 1.15 : 1)) / 100) * 100; }

void finished(State &s, const Plan &plan, const std::string &d, int lot) {
  Facts &f = s.facts;
  const std::string id = plan.id;
  if (id == "bridge") f.open = true, f.bridgeShut = 0;
  else if (id == "looms") {
    s.mill.modern = true;
    s.mill.level++;
    if (const auto w = f.wear.find("mill"); w != f.wear.end()) w->second = std::min(100.0, w->second + 40);
  } else if (id == "dredge") f.dredged = true;
  else if (id == "ferry") f.ferry2 = true;
  else if (id == "roads") f.roads = std::max(f.roads, 94.0), f.roadShut = 0;
  else if (id == "tram") f.tram = true;
  else if (id == "clean") f.clean = true;
  else if (id == "ward") f.ward = 48;
  else if (id == "camp") f.camp[d] = CAMP_WEEKS;
  else if (id == "centre") f.centre[d] = 1;
  else if (id == "land") openLand(s, d);
  else if (id == "tramline") f.lines[d] = 1;
  else if (id == "power") {
    f.power++;
    make(s, "coal", FIRST_COAL); // the first coal is part of the price
    for (auto &l : s.lots) if (l.kind == "station") { if (l.on) l.up = l.floors() + 1; else l.on = std::max(1, s.week); }
  }
  else if (id == "turbines") f.turbines++;
  else if (id == "streets") f.paved = true, f.roads = std::max(f.roads, 90.0);
  else if (Lot *l = s.lot(lot)) {
    if (l->on) l->up = l->floors() + 1;
    else l->on = std::max(1, s.week);
  }
}
double needed(const State &s, const std::string &g) {
  double t = 0;
  for (const auto &p : s.projects) { const double n = findPlan(p.plan)->needs(g); t += n - std::floor((n * p.paid) / 4); }
  return t;
}
double homes(const State &s) {
  int camps = 0;
  for (const char *d : {"harbour", "old", "quarry"}) if (const auto c = s.facts.camp.find(d); c != s.facts.camp.end() && c->second > 0) camps += CAMP_HOMES;
  return count(s, "cottage") * 5 + count(s, "flats") * 30 + camps;
}
double homes(const State &s, const std::string &d) {
  const auto c = s.facts.camp.find(d);
  return count(s, "cottage", d) * 5 + count(s, "flats", d) * 30 + (c != s.facts.camp.end() && c->second > 0 ? CAMP_HOMES : 0);
}
double room(const State &s) { return clamp(1 + (homes(s) - population(s)) / 30, 0, 1); }

void works(State &s) {
  Economy &e = s.eco;
  double used = 0;
  for (auto &p : s.projects) {
    const Plan &plan = *findPlan(p.plan);
    const Bid &bid = *findBid(p.bid);
    p.wait.reset();
    if (p.done >= p.paid && !payPart(s, p, plan, bid)) continue;
    p.done = std::min<double>(p.paid, p.done + (4 / jsRound(plan.weeks / bid.pace)) * (s.plan() ? e.buildPace : 1));
    used += 20 * bid.home;
    if (p.done > 3.999) finish(s, p);
  }
  s.projects.erase(std::remove_if(s.projects.begin(), s.projects.end(), [](const Project &p) { return !(p.done < 3.999); }), s.projects.end());
  e.workLeft = std::max(0.0, e.workLeft * 0.985);
  const auto rising = std::count_if(s.lots.begin(), s.lots.end(), [](const Lot &l) { return l.rise.value_or(0) != 0; });
  const double base = 20 + s.facts.rule("upkeep") * 0.06 + (e.dept ? 8 : 0) + (e.bank && !s.plan() ? std::min(14.0, e.bank->lend / 45) : 0) + std::min(10.0, rising * 5.0);
  e.buildJobs += clamp(std::min(38.0, jsRound(base + used)) - e.buildJobs, -1, 3);
  if (e.money.at("build") < 2000) e.buildJobs = std::min(e.buildJobs, 12.0);
}

int lines(const State &s) { int n = 0; for (const auto &l : s.facts.lines) n += l.second != 0; return n; }
double centre(const State &s, const std::string &d) { const auto c = s.facts.centre.find(d); return c == s.facts.centre.end() ? 0 : std::min(1.0, c->second / CENTRE_KNOWN); } // games saved before 29 December 2026 count up to 48
void centres(State &s, double part) {
  int open = 0;
  for (auto &c : s.facts.centre) if (c.second > 0) c.second = std::min(CENTRE_KNOWN, c.second + 1), open++;
  if (open) pay(s, "state", "rosa", open * CENTRE_STAFF * part, "Youth and family centres");
}
void accidents(State &s, double keep) {
  Facts &f = s.facts;
  if (f.open) {
    f.bridgeCond = clamp(f.bridgeCond - 0.24 * (2 - f.bridgeQuality) + 0.27 * keep, 0, 100);
    if (f.bridgeShut != 0) {
      if (--f.bridgeShut == 0) {
        f.bridgeCond = 80;
        say(s, "The bridge is open again.", "good");
      }
    } else if (f.bridgeCond < 50) {
      const double x = (50 - f.bridgeCond) / 50;
      if (next(s.rng) < x * x * 0.05) {
        f.bridgeShut = 14;
        pay(s, "state", "build", 5200, "Accidents");
        s.eco.workLeft += 120;
        swayDistrict(s, "quarry", -12, -5);
        say(s, "Part of the bridge has collapsed. People had warned you. Repairs cost 5,200 and take 14 weeks.", "bad");
      }
    }
  }
  if (f.roadShut != 0) f.roadShut--;
  else if (f.roads < 50) {
    const double x = (50 - f.roads) / 50;
    if (next(s.rng) < x * x * 0.05) {
      f.roadShut = 8;
      pay(s, "state", "build", 2600, "Accidents");
      f.roads += 14;
      swayDistrict(s, "", -4, -4);
      say(s, "A cart went through the broken harbour road. Two people are hurt. The repair costs 2,600.", "bad");
    }
  }
}
} // namespace commcap
