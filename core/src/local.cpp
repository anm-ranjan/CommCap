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
constexpr double YARD = 70;                // from the yard of the town, as before
} // namespace

double mouths(const State &s) { double n = 0; for (const auto &g : s.groups) n += eats(g); return n; }
double kept(const State &s) { return s.facts.drought > 0 ? 4 : 2; }
void localWeek(State &s) {
  if (!s.local) return;
  Local &l = *s.local;
  l.grain += (clamp(1 + (USUAL - s.eco.goods.at("food") / std::max(1.0, mouths(s))) * DEARER, 0.5, 1.6) - l.grain) * 0.06;
  const double most = l.sea ? openPrice(s, "timber", 1) : FAR;
  const double least = l.sea ? ABROAD : CHEAP;
  l.timber += (least + (most - least) * (1 - std::min(1.0, l.pile / FULL)) - l.timber) * 0.08;
  if (!l.sea || s.facts.quarantine) return;
  const double out = std::floor(l.pile * LOADS * clamp(1 - (l.timber - ABROAD) / 20, 0, 1));
  l.pile -= out, l.sold += out;
  if (s.plan()) pay(s, "abroad", "state", out * ABROAD, "Timber sold abroad");
  else pay(s, "abroad", seller(s), out * ABROAD);
}
bool inland(const State &s) { return s.local && !s.local->sea; }
bool remote(const State &s) { return inland(s) && s.local->carts > 0 && s.local->carts < 100; }
double freight(const State &s) { return inland(s) ? std::min(300.0, s.local->crossed) : 0; }
void stack(State &s, double n) { s.local->pile += n, s.local->felled += n; }
std::optional<std::string> orderGoods(State &s, const std::string &good, double n) {
  if (!s.plan()) return "Merchants decide what they send. Tariffs and roads change what pays.";
  if (good != "food" && good != "cloth") return "Only grain and cloth can be sent.";
  if (!s.local || !(s.local->carts > 0)) return "No way leads to another town.";
  if (!(n >= 0) || n != std::floor(n)) return "Unknown order.";
  const double most = good == "cloth" ? clothCarts(s.local->carts) : s.local->carts;
  if (n > most) return "The way to the other town carries " + whole(most) + " a week at most.";
  (good == "cloth" ? s.local->sendCloth : s.local->send) = n;
  return {};
}
void loadGoods(State &s) {
  if (!s.local) return;
  Local &l = *s.local;
  for (const bool cloth : {false, true}) {
    const double want = l.carts > 0 ? std::min(cloth ? l.sendCloth : l.send, cloth ? clothCarts(l.carts) : l.carts) : 0;
    if (!(want > 0)) continue;
    const char *g = cloth ? "cloth" : "food", *name = cloth ? "cloth" : "grain";
    const double n = std::floor(std::min(want, s.eco.goods.at(g)));
    if (n < want) tell(s, std::string("nosend") + g, "You ordered " + whole(want) + " of " + name + " to the other town, and only " + whole(n) + " could leave. There was no more.", "bad", {}, 24);
    if (n < 1) continue;
    use(s, g, n), (cloth ? l.bales : l.parcel) += n;
  }
}
const char *seller(const State &s) { return inland(s) ? "mill" : "shop"; }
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
  num("grain", l.grain), num("timber", l.timber), num("pile", l.pile), num("order", l.order), num("cloth", l.cloth), num("asked", l.asked), num("crossed", l.crossed), num("sendCloth", l.sendCloth), num("bales", l.bales), num("fields", l.fields), num("rest", l.rest), num("send", l.send), num("carts", l.carts), num("parcel", l.parcel), num("deal", l.deal), num("reach", l.reach), num("voters", l.voters.n), num("support", l.voters.support), num("flow", l.voters.flow), num("owed", l.voters.owed), num("nation", l.nation);
  num("felled", l.felled), num("sold", l.sold), num("got", l.got), num("sent", l.sent);
  if (j.find("sea")) l.sea = j.truth("sea");
  if (j.find("seat")) l.seat = j.truth("seat");
  return l;
}
Json Local::write() const {
  Json j = Json::object();
  j["grain"] = grain, j["timber"] = timber, j["pile"] = pile, j["order"] = order, j["cloth"] = cloth, j["asked"] = asked, j["crossed"] = crossed, j["sendCloth"] = sendCloth, j["bales"] = bales, j["fields"] = fields, j["sea"] = sea, j["seat"] = seat, j["rest"] = rest, j["send"] = send, j["carts"] = carts, j["parcel"] = parcel;
  if (voters.n > 0) j["voters"] = voters.n, j["support"] = voters.support, j["flow"] = voters.flow, j["owed"] = voters.owed, j["nation"] = nation;
  if (deal > 0) j["deal"] = deal, j["reach"] = reach;
  j["felled"] = felled, j["sold"] = sold, j["got"] = got, j["sent"] = sent;
  return j;
}
} // namespace commcap
