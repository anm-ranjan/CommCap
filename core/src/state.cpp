#include "state.hpp"
#include "people.hpp"

namespace commcap {
#define FOLK(X) X(arrived) X(left) X(dead) X(start) X(born) X(came) X(went) X(grown) X(formed) X(gone) X(aged) X(kids)
Folk Folk::read(const Json &j) {
  Folk f;
#define X(k) f.k = j.at(#k).integer();
  FOLK(X)
#undef X
  return f;
}
Json Folk::write() const {
  Json j = Json::object();
#define X(k) j[#k] = k;
  FOLK(X)
#undef X
  return j;
}
Folk Folk::operator-(const Folk &o) const {
  Folk f;
#define X(k) f.k = k - o.k;
  FOLK(X)
#undef X
  return f;
}
static Schooling schooling(const Json &j) { return {j.at("basic").number(), j.at("trade").number(), j.at("high").number()}; }
static Json schooling(const Schooling &s) { Json j = Json::object(); j["basic"] = s.basic; j["trade"] = s.trade; j["high"] = s.high; return j; }

State State::read(Json j) {
  State s;
  s.side = j.at("side").text();
  s.week = j.at("week").integer();
  s.young = j.at("young").integer();
  s.rng = static_cast<int32_t>(j.at("rng").number());
  s.folk = Folk::read(j.at("folk"));
  s.folkWas = Folk::read(j.at("folkWas"));
  if (!j.at("vital").isNull()) s.vital = Folk::read(j.at("vital"));
  for (const auto &g : j.at("groups").items) s.groups.push_back({g.at("id").text(), g.at("n").integer(), g.at("kids").integers(), g.at("out").integer(), g.at("trust").number(), g.at("was").number(), {}, g});
  for (const auto &l : j.at("lots").items) {
    const Json *d = l.find("d"), *up = l.find("up");
    s.lots.push_back({l.at("kind").text(), d && !d->isNull() ? d->text() : "", l.at("on").integer(), up && !up->isNull() ? up->integer() : 0});
  }
  for (const auto &f : j.at("firms").items) s.firms.push_back({f.at("k").text(), f.at("hands").integer()});
  s.millLevel = j.at("mill").at("level").number();
  s.millJobs = j.at("mill").at("jobs").number();
  const Json &p = j.at("policy"), &l = j.at("learn");
  s.policy = {p.at("primary").number(), p.at("trades").number(), p.at("university").number()};
  s.learn.taught = l.at("taught").numbers();
  s.learn.skilled = l.at("skilled").numbers();
  s.learn.away = l.at("away").numbers();
  s.learn.young = schooling(l.at("young"));
  s.learn.adults = schooling(l.at("adults"));
  s.learn.shops = l.at("shops").integer();
  s.learn.n = l.at("n").integer();
  s.learn.young0 = l.at("young0").integer();
  s.learn.formed = l.at("formed").integer();
  s.learn.known = l.at("known").number();
  for (const auto &m : j.at("cast").at("now").members) s.castNow.emplace_back(m.first, m.second.text());
  s.castRetired = j.at("cast").at("retired").texts();
  for (const auto &n : j.at("news").items) {
    News x{n.at("w").integer(), n.at("text").text(), n.at("tone").text(), {}};
    if (!n.at("id").isNull()) x.id = n.at("id").text();
    s.news.push_back(std::move(x));
  }
  s.facts = Facts::read(j);
  s.foe = Foe::read(j.at("foe"));
  s.term = j.at("term").integer();
  if (s.plan()) s.party = j.at("party").number(), s.over2 = j.at("over2").number();
  for (const auto &p : j.at("projects").items) s.building.push_back(p.at("plan").text());
  s.rest = std::move(j);
  return s;
}

Json State::write() const {
  Json j = rest;
  j["week"] = week;
  j["young"] = young;
  j["rng"] = static_cast<int>(rng);
  j["folk"] = folk.write();
  j["folkWas"] = folkWas.write();
  j["vital"] = vital ? vital->write() : Json();
  Json gs = Json::array();
  for (const auto &g : groups) {
    Json x = g.rest;
    x["n"] = g.n;
    x["kids"] = Json::list(g.kids);
    x["trust"] = g.trust;
    x["was"] = g.was;
    if (g.mood) x["mood"] = *g.mood;
    gs.items.push_back(std::move(x));
  }
  j["groups"] = std::move(gs);
  j["foe"] = foe.write();
  if (plan()) j["party"] = party, j["over2"] = *over2;
  for (const auto &x : facts.shift) j["shift"][x.first] = x.second;
  Json l = Json::object();
  l["taught"] = Json::list(learn.taught);
  l["skilled"] = Json::list(learn.skilled);
  l["away"] = Json::list(learn.away);
  l["young"] = schooling(learn.young);
  l["adults"] = schooling(learn.adults);
  l["shops"] = learn.shops;
  l["n"] = learn.n;
  l["young0"] = learn.young0;
  l["formed"] = learn.formed;
  l["known"] = learn.known;
  j["learn"] = std::move(l);
  Json now = Json::object();
  for (const auto &c : castNow) now[c.first] = c.second;
  j["cast"]["now"] = std::move(now);
  j["cast"]["retired"] = Json::list(castRetired);
  Json ns = Json::array();
  for (const auto &n : news) {
    Json x = Json::object();
    x["w"] = n.w;
    x["text"] = n.text;
    x["tone"] = n.tone;
    x["id"] = n.id ? Json(*n.id) : Json();
    ns.items.push_back(std::move(x));
  }
  j["news"] = std::move(ns);
  return j;
}

int population(const State &s) { int n = 0; for (const auto &g : s.groups) n += g.n; return n; }
int count(const State &s, const std::string &kind, const std::string &district) {
  int n = 0;
  for (const auto &l : s.lots) if (l.kind == kind && l.on && (district.empty() || l.d == district)) n += 1 + l.up;
  return n;
}
void say(State &s, const std::string &text, const std::string &tone, std::optional<std::string> id) {
  s.news.insert(s.news.begin(), News{s.week, named(s, text), tone, std::move(id)});
  if (s.news.size() > 40) s.news.pop_back();
}
} // namespace commcap
