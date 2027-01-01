#include "arrivals.hpp"
#include "kin.hpp"
#include "electric.hpp"
#include "people.hpp"
#include "politics.hpp"
#include "wants.hpp"
#include "works.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr int WEEKS = 12; // a wave arrives over this many weeks
constexpr double PARK = 170;
const char *const INTO[] = {"palesa", "karel", "jonah", "amara", "themba"}; // the trades newcomers look for work in

int freeHomes(const State &s) { return static_cast<int>(std::max(0.0, std::floor(homes(s) - taken(s) - s.young / 2.0))); }
void announce(State &s) {
  const double mood = approval(s), pace = s.pace == "calm" ? 0.7 : s.pace == "stormy" ? 1.3 : 1;
  std::vector<std::pair<const char *, double>> list = {{"war", 2}};
  if (mood > 48) list.emplace_back("village", 3);
  if (mood > s.facts.rivalLife + 3) list.emplace_back("rival", 2);
  double all = 0;
  for (const auto &l : list) all += l.second;
  double x = next(s.rng) * all;
  const char *k = nullptr;
  for (const auto &l : list) if ((x -= l.second) <= 0) { k = l.first; break; }
  Wave w;
  w.k = k ? k : list[0].first;
  w.n = w.left = roundInt(population(s) * (0.05 + 0.07 * next(s.rng)) * pace * (1 + 0.15 * (s.term - 1)));
  w.at = s.week + roundInt(paceOf(s).lead * 0.7);
  s.flow.next = w.at + 72 + floorInt(next(s.rng) * 60);
  s.wave = std::move(w);
}
} // namespace

std::optional<Shortage> shortage(const State &s) {
  const double n = population(s);
  const auto soon = [&](const char *plan) { return static_cast<double>(std::count_if(s.projects.begin(), s.projects.end(), [&](const Project &p) { return p.plan == plan; })); };
  std::vector<Shortage> rows;
  const auto add = [&](const char *name, double need, double have) { rows.push_back({name, std::ceil(need), std::max(0.0, std::ceil(need - have))}); };
  const double rising = static_cast<double>(std::count_if(s.lots.begin(), s.lots.end(), [](const Lot &l) { return l.kind == "cottage" && l.rise.value_or(0); }));
  add("homes", n + s.young / 2.0, homes(s) + soon("flats") * 30 + rising * 5 + soon("camp") * 40);
  add("places at a clinic", n, (count(s, "clinic") + soon("clinic")) * 230);
  add("school places", pupils(s), (count(s, "school") + soon("school")) * 60);
  add("households with a park", n, (count(s, "park") + soon("park")) * PARK);
  const double watts = (wanting(s)[Appliances] * n) / population(s) + factoryWatts(s);
  if (watts >= 10) add("homes' worth of electric power", watts, capacity(s) + (soon("power") + soon("turbines")) * POWER);
  const Shortage *worst = nullptr;
  for (const auto &r : rows) if (r.short_ > r.need * 0.03 && (!worst || r.short_ / r.need > worst->short_ / worst->need)) worst = &r;
  return worst ? std::optional<Shortage>(*worst) : std::nullopt;
}

void arrivals(State &s) {
  for (const char *d : {"harbour", "old", "quarry"}) {
    double &left = s.facts.camp[d];
    if (left > 0 && --left == 0) say(s, "The emergency homes in " + districtName(d) + " have fallen apart. Whoever still lived there needs another roof.", "bad");
  }
  if (s.week % 12 == 0) {
    s.flow.h.push_back(s.folk.arrived);
    if (s.flow.h.size() > 8) s.flow.h.erase(s.flow.h.begin());
  }
  if (!s.wave) {
    if (s.week >= s.flow.next && !s.facts.closed) announce(s);
    return;
  }
  Wave &w = *s.wave;
  if (!w.asked) {
    if (!s.eco.ask.isNull() || !s.eco.todo.isNull() || !s.over.isNull()) return;
    w.asked = true;
    w.at = std::max(w.at, s.week + 8);
    ask(s, "wave");
    return;
  }
  if (!w.gate && asked(s, "wave")) return; // the question is still open
  if (w.gate == "shut" || s.facts.closed) { s.wave.reset(); return; }
  if (!w.gate || s.week < w.at) return;
  const int rest = std::max(1, w.at + WEEKS - s.week), all = (w.left + rest - 1) / rest, k = w.gate == "room" ? std::min(all, freeHomes(s)) : all;
  for (int i = 0; i < k; i++) {
    Group &g = s.group(INTO[w.came % 5]);
    arrive(s, g);
    if (!s.plan()) g.out++;
    w.left--;
    w.came++;
  }
  if (w.left > 0 && rest > 1) return;
  const auto f = shortage(s);
  say(s, std::to_string(w.came) + " new families live here now" + (w.left ? ", and " + std::to_string(w.left) + " found no home and moved on" : "") + ". " + (f ? "The town is short of " + whole(f->short_) + " " + f->name + "." : "There is room for all of them."), f ? "bad" : "good");
  s.flow.last = Json::object();
  s.flow.last["k"] = w.k;
  s.flow.last["n"] = w.came;
  s.flow.last["w"] = s.week;
  s.wave.reset();
}
} // namespace commcap
