#include "spirits.hpp"
#include "ledger.hpp"
#include "planning.hpp"
#include "electric.hpp"
#include "firms.hpp"
#include "hardship.hpp"
#include "profile.hpp"
#include "who.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr double JAMMED = 0.6, LACKING = 0.6, DARK = 0.3; // hours lost when the machine is broken, when material is missing, and without any electric power
constexpr double SLUR = 0.25;                             // how fast the count of idle hours follows. Below NOTHING it is forgotten.
constexpr double NOTHING = 0.02;
constexpr double HABIT = 0.2, IDLE = 0.8, MONEY = 0.35, TIRED = 0.2; // what each reason adds to the thirst
constexpr double USUAL = 0.28, TOP = 80;                  // drinking that harms nobody, and the highest wear it leads to
constexpr double SINK = 0.03, RISE = 0.02;                // how fast people fall into it, and how fast they come out
constexpr double SIP = 0.4, KEEP = 60;                    // bottles a week for a thirst of 1, and crowns nobody spends on them
constexpr double LOST = 0.45;                             // of the work, if everybody were worn down completely
constexpr double AT_HOME = 0.45;             // of the spirits that become too dear, so much is made at home
constexpr double HOME_MADE = 0.3, DEAR = 10, DEAREST = 20; // the pull this gives the hidden trade, and the prices between which it grows
} // namespace

const char *Thirst::most() const { return idle >= money && idle >= tired && idle > 0.03 ? "idle" : money >= tired && money > 0.03 ? "money" : tired > 0.03 ? "tired" : "habit"; }
void standStill(State &s, const std::vector<std::pair<std::string, double>> &hands, const std::vector<std::string> &lacking, bool bricksWait) {
  if (!s.houses) return;
  auto &list = s.planned->still;
  for (const auto &[k, n] : hands) {
    double most = 0;
    const char *why = "";
    const auto count = [&](const char *w, double x) { if (x > most) most = x, why = w; };
    if (n > 0 && exists(s, k)) {
      const auto j = s.facts.jam.find(k);
      count("jam", j != s.facts.jam.end() && j->second != 0 ? JAMMED : 0);
      count("room", std::max(0.0, n - places(s, k)) / n);
      count("goods", std::find(lacking.begin(), lacking.end(), k) != lacking.end() ? LACKING : 0);
      count("site", k == "build" && bricksWait ? LACKING : 0);
      count("power", s.facts.power != 0 && (k == "mill" || findIndustry(k)) ? DARK * (1 - workShare(s)) : 0);
    }
    Still &x = list[k];
    x.share = fine(x.share + (most - x.share) * SLUR);
    if (most > NOTHING) x.why = why;
    if (x.share < NOTHING && most < NOTHING) list.erase(k);
  }
}
double still(const State &s, const std::string &k) { const auto i = s.planned->still.find(k); return i == s.planned->still.end() ? 0 : i->second.share; }
Thirst thirst(const State &s, const Household &h) {
  const bool works = !h.kind->is("pension") && !h.kind->owner();
  return {HABIT, works ? IDLE * still(s, h.work) : 0, MONEY * clamp((h.savings - 450) / 1100, 0, 1), works ? TIRED * s.facts.tired : 0};
}
double bought(double price) { return clamp(1.6 - price * 0.075, 0.1, 1.4); }
double drunk(double price) { const double x = bought(price); return x + AT_HOME * std::max(0.0, 1 - x); }
double moonshine(const State &s) { return s.houses ? HOME_MADE * clamp((s.facts.rule("spirits") - DEAR) / (DEAREST - DEAR), 0, 1) : 0; }
void drinks(State &s) {
  if (!s.houses || !s.plan()) return;
  const double price = s.facts.rule("spirits"), part = drunk(price), sold = bought(price), doctors = healing(s);
  collect(s, "state", [&](const Who &w) { return std::min(std::max(0.0, w.money - KEEP) * 0.1, price * SIP * thirst(s, *w.h).all() * sold); }, "Spirits sold");
  double worn = 0;
  for (auto &h : s.houses->list) {
    const double goal = std::min(TOP, 100 * helped(s, h).fall * std::max(0.0, thirst(s, h).all() * part - USUAL));
    h.worn = fine(h.worn + (goal - h.worn) * (goal > h.worn ? SINK / doctors : RISE * doctors * helped(s, h).rise));
    worn += h.worn > 25;
  }
  if (worn > static_cast<double>(s.houses->list.size()) * 0.08) tell(s, "drinking", "The canteen sells more bottles than soup. On paper, every plan is met.", "bad", {}, 96);
}
double hangover(const State &s, const std::string &k) {
  if (!s.houses) return 0;
  double t = 0, n = 0;
  for (const auto &h : s.houses->list) if (h.work == k) t += h.worn, n++;
  return n > 0 ? LOST * t / n / 100 : 0;
}
} // namespace commcap
