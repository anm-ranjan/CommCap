#include "local.hpp"
#include "ledger.hpp"
#include "people.hpp"
#include "prices.hpp"
#include "state.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr double USUAL = 2.4;              // weeks of bread that an ordinary town has in store
constexpr double DEARER = 0.2;             // how much the price changes for each week more or less
constexpr double CHEAP = 20, FULL = 90;    // the price of timber when the pile is full, and how much that is
constexpr double ABROAD = 52, LOADS = 0.15; // what ships pay for it, and the part of the pile they take in a week when it is worth no more in town
constexpr double FAR = 160;                // what it costs where no ship comes and none is left
constexpr double WORTH = 24, SPAN = 50;    // below the first price nobody fells, and that much above it everybody does
constexpr double YARD = 70;                // from the yard of the town, as before
} // namespace

double mouths(const State &s) { double n = 0; for (const auto &g : s.groups) n += eats(g); return n; }
void localWeek(State &s) {
  if (!s.local) return;
  Local &l = *s.local;
  l.grain += (clamp(1 + (USUAL - s.eco.goods.at("food") / std::max(1.0, mouths(s))) * DEARER, 0.5, 1.6) - l.grain) * 0.06;
  const double most = l.sea ? openPrice(s, "timber", 1) : FAR;
  const double least = l.sea ? ABROAD : CHEAP;
  l.timber += (least + (most - least) * (1 - std::min(1.0, l.pile / FULL)) - l.timber) * 0.08;
  l.rest += l.woods * clamp((l.timber - WORTH) / SPAN, 0, 1);
  const double n = std::floor(l.rest);
  l.rest -= n, l.pile += n, l.felled += n;
  if (!l.sea || s.facts.quarantine) return;
  const double out = std::floor(l.pile * LOADS * clamp(1 - (l.timber - ABROAD) / 20, 0, 1));
  l.pile -= out, l.sold += out;
  if (s.plan()) pay(s, "abroad", "state", out * ABROAD, "Timber sold abroad");
  else pay(s, "abroad", seller(s), out * ABROAD);
}
std::optional<std::string> orderGrain(State &s, double n) {
  if (!s.plan()) return "Merchants decide what they send. Tariffs and roads change what pays.";
  if (!s.local || !(s.local->carts > 0)) return "No way leads to another town.";
  if (!(n >= 0) || n != std::floor(n)) return "Unknown order.";
  if (n > s.local->carts) return "The way to the other town carries " + whole(s.local->carts) + " a week at most.";
  s.local->send = n;
  return {};
}
void loadGrain(State &s) {
  if (!s.local || !(s.local->send > 0)) return;
  Local &l = *s.local;
  const double want = std::min(l.send, l.carts), n = std::floor(std::min(want, s.eco.goods.at("food")));
  if (n < want) tell(s, "nosend", "You ordered " + whole(want) + " of grain to the other town, and only " + whole(n) + " could leave. There was no more.", "bad", {}, 24);
  if (n < 1) return;
  use(s, "food", n), l.parcel += n;
}
const char *seller(const State &s) { return s.local && s.local->woods > 0 ? "farm" : "shop"; }
bool timberFor(const State &s, double n, double yard) { return s.eco.goods.at("timber") >= yard || (s.local && s.local->pile >= n); }
void takeTimber(State &s, double n, int lot, const char *payer) {
  if (s.local && s.local->pile >= n) {
    s.local->pile -= n, s.local->sold += n;
    pay(s, *payer ? payer : "state", seller(s), n * s.local->timber, *payer ? nullptr : "Timber");
    return;
  }
  use(s, "timber", n, lot);
  if (*payer) pay(s, payer, "state", n * YARD, "Timber sold");
}
Local Local::read(const Json &j) {
  Local l;
  const auto num = [&](const char *k, double &x) { if (const Json *v = j.find(k)) x = v->number(); };
  num("grain", l.grain), num("timber", l.timber), num("pile", l.pile), num("woods", l.woods), num("fields", l.fields), num("rest", l.rest), num("send", l.send), num("carts", l.carts), num("parcel", l.parcel), num("voters", l.voters.n), num("support", l.voters.support), num("nation", l.nation);
  num("felled", l.felled), num("sold", l.sold), num("got", l.got), num("sent", l.sent);
  if (j.find("sea")) l.sea = j.truth("sea");
  if (j.find("seat")) l.seat = j.truth("seat");
  return l;
}
Json Local::write() const {
  Json j = Json::object();
  j["grain"] = grain, j["timber"] = timber, j["pile"] = pile, j["woods"] = woods, j["fields"] = fields, j["sea"] = sea, j["seat"] = seat, j["rest"] = rest, j["send"] = send, j["carts"] = carts, j["parcel"] = parcel;
  if (voters.n > 0) j["voters"] = voters.n, j["support"] = voters.support, j["nation"] = nation;
  j["felled"] = felled, j["sold"] = sold, j["got"] = got, j["sent"] = sent;
  return j;
}
} // namespace commcap
