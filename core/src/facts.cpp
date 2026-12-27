#include "facts.hpp"

namespace commcap {
namespace {
double num(const Json &j, const char *k, double or_ = 0) {
  const Json *x = j.find(k);
  return x && x->type == Json::Type::Number ? x->num : or_;
}
/** What JavaScript counts as true */
bool yes(const Json &j, const char *k) {
  const Json *x = j.find(k);
  if (!x) return false;
  switch (x->type) {
    case Json::Type::Null: return false;
    case Json::Type::Bool: return x->flag;
    case Json::Type::Number: return x->num != 0;
    case Json::Type::String: return !x->str.empty();
    default: return true;
  }
}
Numbers table(const Json &j, const char *k) {
  Numbers out;
  if (const Json *t = j.find(k)) for (const auto &m : t->members) if (m.second.type == Json::Type::Number) out[m.first] = m.second.num;
  return out;
}
} // namespace

Facts Facts::read(const Json &j) {
  Facts f;
  f.rent = table(j, "rent");
  f.camp = table(j, "camp");
  f.wage = table(j, "wage");
  f.policy = table(j, "policy");
  f.pay = table(j, "pay");
  f.wear = table(j, "wear");
  f.target = table(j, "target");
  if (const Json *s = j.find("shift")) for (const auto &m : s->members) f.shift.emplace_back(m.first, m.second.number());
  if (yes(j, "strike")) f.strike = Strike{j.at("strike").at("at").text(), num(j.at("strike"), "left")};
  const Json &bridge = j.at("bridge"), &price = j.at("price"), &life = j.at("life");
  f.open = yes(bridge, "open");
  f.bridgeShut = num(bridge, "shut");
  f.bridgeCond = num(bridge, "cond");
  f.bridgeQuality = num(bridge, "quality", 1);
  f.dredged = yes(j, "dredged");
  f.thin = num(j, "thin");
  f.doctors = num(j, "doctors");
  f.ferry2 = yes(j, "ferry2");
  f.tram = yes(j, "tram");
  f.clean = yes(j, "clean");
  f.paved = yes(j, "paved");
  f.quarantine = yes(j, "quarantine");
  f.broke = yes(j, "broke");
  f.part = num(j, "part", 1);
  f.fever = num(j, "fever");
  f.ward = num(j, "ward");
  f.roads = num(j, "roads");
  f.roadShut = num(j, "roadShut");
  f.power = num(j, "power");
  const Json &h = j.at("flow").at("h");
  f.arrivedBefore = h.items.empty() ? 0 : h.items.front().number();
  f.ship = num(life, "ship", 1);
  f.ware = num(life, "ware", 1);
  f.own = num(life, "own");
  f.leaf = num(life, "leaf");
  f.drive = num(life, "drive");
  f.standing = table(life, "std");
  f.priceCloth = num(price, "cloth");
  f.priceFood = num(price, "food");
  f.priceOwnFood = num(price, "ownFood");
  f.cold = num(j, "cold");
  f.tired = num(j, "tired");
  f.closed = yes(j, "closed");
  if (const Json *q = j.find("queue")) f.queueFood = num(*q, "food"), f.queueCloth = num(*q, "cloth");
  if (const Json *r = j.find("reforms")) f.press = yes(*r, "press"), f.reforms = static_cast<int>(r->members.size());
  return f;
}
void Facts::write(Json &j) const {
  const auto put = [&](const char *k, const Numbers &t) { for (const auto &x : t) j[k][x.first] = x.second; };
  // Written only when it changed, so that a field an old save lacks stays missing
  const auto flag = [](Json &at, const char *k, bool v) { if (yes(at, k) != v) at[k] = v; };
  const auto number = [](Json &at, const char *k, double v, double or_ = 0) { if (num(at, k, or_) != v) at[k] = v; };
  put("camp", camp);
  put("wage", wage);
  put("policy", policy);
  put("wear", wear);
  for (const auto &x : shift) j["shift"][x.first] = x.second;
  if (!strike) j["strike"] = Json();
  Json &b = j["bridge"];
  flag(b, "open", open);
  number(b, "shut", bridgeShut);
  number(b, "cond", bridgeCond);
  number(b, "quality", bridgeQuality, 1);
  flag(j, "ferry2", ferry2);
  flag(j, "tram", tram);
  flag(j, "clean", clean);
  flag(j, "paved", paved);
  flag(j, "dredged", dredged);
  number(j, "fever", fever);
  number(j, "doctors", doctors);
  number(j, "ward", ward);
  number(j, "roads", roads);
  number(j, "roadShut", roadShut);
  number(j, "power", power);
  number(j, "thin", thin);
}
} // namespace commcap
