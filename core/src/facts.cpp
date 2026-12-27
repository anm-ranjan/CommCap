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
  f.money = table(j, "money");
  f.rent = table(j, "rent");
  f.camp = table(j, "camp");
  f.wage = table(j, "wage");
  f.policy = table(j, "policy");
  f.pay = table(j, "pay");
  f.wear = table(j, "wear");
  f.target = table(j, "target");
  if (const Json *s = j.find("shift")) for (const auto &m : s->members) f.shift.emplace_back(m.first, m.second.number());
  if (yes(j, "strike")) f.strike = Strike{j.at("strike").at("at").text(), num(j.at("strike"), "left")};
  const Json &shut = j.at("shut");
  for (const auto &d : j.at("deals").items) {
    const Json *g = d.find("good");
    if (!g || g->type != Json::Type::String || g->str != "tea" || yes(shut, d.at("who").text().c_str())) continue;
    const Json *o = d.find("offer");
    f.tea = TeaDeal{d.at("who").text(), o && o->type == Json::Type::String ? o->str : "", num(d, "size"), num(d, "price")};
    break;
  }
  const Json &bridge = j.at("bridge"), &mill = j.at("mill"), &price = j.at("price"), &life = j.at("life");
  f.open = yes(bridge, "open");
  f.bridgeShut = num(bridge, "shut");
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
  f.heatTea = num(j.at("heat"), "tea", 1);
  f.ship = num(life, "ship", 1);
  f.ware = num(life, "ware", 1);
  f.own = num(life, "own");
  f.leaf = num(life, "leaf");
  f.drive = num(life, "drive");
  f.standing = table(life, "std");
  f.priceCloth = num(price, "cloth");
  f.priceFood = num(price, "food");
  f.priceOwnFood = num(price, "ownFood");
  f.millCap = num(mill, "cap");
  f.millShare = num(mill, "share");
  f.millModern = yes(mill, "modern");
  if (const Json *b = j.find("bank"); b && !b->isNull())
    f.bank = {num(*b, "credit"), num(*b, "land", 1), num(*b, "held"), num(*b, "saved"), num(*b, "bust"), num(*b, "hit")};
  f.mono = num(j, "mono");
  f.suit = yes(j, "suit");
  f.cold = num(j, "cold");
  f.tired = num(j, "tired");
  f.closed = yes(j, "closed");
  if (const Json *q = j.find("queue")) f.queueFood = num(*q, "food"), f.queueCloth = num(*q, "cloth");
  if (const Json *r = j.find("reforms")) f.press = yes(*r, "press"), f.reforms = static_cast<int>(r->members.size());
  return f;
}
} // namespace commcap
