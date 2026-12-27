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
static std::optional<double> maybe(const Json &j, const char *k) { const Json *x = j.find(k); return x && !x->isNull() ? std::optional<double>(x->number()) : std::nullopt; }
static std::optional<int> maybeInt(const Json &j, const char *k) { const Json *x = j.find(k); return x && !x->isNull() ? std::optional<int>(x->integer()) : std::nullopt; }
/** Writes a field that may be missing, and removes it when it is gone */
template <class T> static void set(Json &j, const char *k, const std::optional<T> &v) { if (v) j[k] = *v; else j.erase(k); }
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
  for (const auto &g : j.at("groups").items) s.groups.push_back({g.at("id").text(), g.at("n").integer(), g.at("kids").integers(), g.at("out").integer(), g.at("moved").integer(), maybeInt(g, "firm"), g.at("trust").number(), g.at("was").number(), g.find("serv") ? g.at("serv").number() : 0, {}, g});
  for (const auto &l : j.at("lots").items) {
    const Json *d = l.find("d");
    s.lots.push_back({l.at("id").integer(), l.at("kind").text(), d && !d->isNull() ? d->text() : "", l.at("on").integer(), maybeInt(l, "up"), maybeInt(l, "rise"), l});
  }
  for (const auto &f : j.at("firms").items) {
    Firm x;
    x.k = f.at("k").text();
    x.lot = f.at("lot").integer();
    x.size = f.at("size").integer();
#define X(k) x.k = maybeInt(f, #k).value_or(0);
    X(want) X(hands) X(low) X(leaves) X(grow) X(free)
#undef X
    x.rest = maybe(f, "rest").value_or(0);
    x.stake = f.find("stake") && f.at("stake").flag;
    x.born = maybe(f, "born"), x.mood = maybe(f, "mood"), x.goal = maybe(f, "goal"), x.cushion = maybe(f, "cushion");
    x.glad = maybeInt(f, "glad"), x.sour = maybeInt(f, "sour"), x.built = maybeInt(f, "built");
    if (const Json *b = f.find("sad")) x.sad = b->flag;
    x.raw = f;
    s.firms.push_back(std::move(x));
  }
  const Json &m = j.at("mill"), &l = j.at("learn");
  s.mill = {m.at("jobs").number(), m.at("cap").number(), m.at("level").number(), maybe(m, "price").value_or(0), maybe(m, "share").value_or(0), m.find("modern") && m.at("modern").flag, maybe(m, "mood"), maybe(m, "goal"), maybeInt(m, "glad"), maybeInt(m, "sour")};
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
  for (const auto &c : j.at("cast").at("now").members) s.castNow.emplace_back(c.first, c.second.text());
  s.castRetired = j.at("cast").at("retired").texts();
  for (const auto &n : j.at("news").items) {
    News x{n.at("w").integer(), n.at("text").text(), n.at("tone").text(), {}};
    if (!n.at("id").isNull()) x.id = n.at("id").text();
    s.news.push_back(std::move(x));
  }
  s.facts = Facts::read(j);
  s.eco = Economy::read(j);
  s.foe = Foe::read(j.at("foe"));
  s.term = j.at("term").integer();
  if (s.plan()) s.party = j.at("party").number(), s.over2 = j.at("over2").number();
  for (const auto &p : j.at("projects").items) {
    const Json *d = p.find("d"), *lot = p.find("lot"), *w = p.find("wait");
    Project x;
    x.id = maybeInt(p, "id").value_or(-1);
    x.plan = p.at("plan").text();
    x.d = d && !d->isNull() ? d->text() : "";
    x.bid = p.at("bid").text();
    x.lot = lot && lot->type == Json::Type::Number ? lot->integer() : -1; // works without a lot keep their name there
    x.paid = p.at("paid").integer();
    x.done = p.at("done").number();
    x.parts = p.at("parts").numbers();
    if (w && !w->isNull()) x.wait = w->text();
    x.raw = p;
    s.projects.push_back(std::move(x));
  }
  s.over = !j.at("over").isNull();
  s.pace = j.at("pace").text();
  s.seq = j.at("seq").integer();
  s.nextAsk = j.at("nextAsk").integer();
  for (const auto &x : j.at("plan").items) s.fate.emplace_back(x.at("id").text(), x.at("w").integer());
  s.wave = j.at("wave");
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
    x["out"] = g.out;
    x["moved"] = g.moved;
    if (g.firm) x["firm"] = *g.firm;
    x["kids"] = Json::list(g.kids);
    x["trust"] = g.trust;
    x["was"] = g.was;
    if (g.mood) x["mood"] = *g.mood;
    gs.items.push_back(std::move(x));
  }
  j["groups"] = std::move(gs);
  eco.write(j);
  j["foe"] = foe.write();
  if (plan()) j["party"] = party, j["over2"] = *over2;
  facts.write(j);
  Json &m = j["mill"];
  m["jobs"] = mill.jobs;
  m["cap"] = mill.cap;
  m["level"] = mill.level;
  if (mill.modern) m["modern"] = true;
  set(m, "mood", mill.mood);
  set(m, "goal", mill.goal);
  set(m, "glad", mill.glad);
  set(m, "sour", mill.sour);
  Json &ls = j["lots"];
  for (size_t i = 0; i < lots.size(); i++) {
    ls.items[i]["on"] = lots[i].on;
    set(ls.items[i], "up", lots[i].up);
    set(ls.items[i], "rise", lots[i].rise);
  }
  Json fs = Json::array(), ps = Json::array();
  for (const auto &f : firms) {
    Json x = f.raw;
    x["size"] = f.size;
#define X(k) x[#k] = f.k;
    X(want) X(hands) X(low) X(leaves) X(grow) X(free) X(rest) X(stake)
#undef X
#define X(k) set(x, #k, f.k);
    X(born) X(mood) X(goal) X(cushion) X(glad) X(sour) X(built) X(sad)
#undef X
    fs.items.push_back(std::move(x));
  }
  j["firms"] = std::move(fs);
  for (const auto &p : projects) {
    Json x = p.raw;
    x["paid"] = p.paid;
    x["done"] = p.done;
    x["parts"] = Json::list(p.parts);
    x["wait"] = p.wait ? Json(*p.wait) : Json();
    ps.items.push_back(std::move(x));
  }
  j["projects"] = std::move(ps);
  j["pace"] = pace;
  j["seq"] = seq;
  j["nextAsk"] = nextAsk;
  j["wave"] = wave;
  for (const auto &x : logged) j["log"].items.push_back(x);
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
  for (const auto &l : s.lots) if (l.kind == kind && l.on && (district.empty() || l.d == district)) n += 1 + l.floors();
  return n;
}
void say(State &s, const std::string &text, const std::string &tone, std::optional<std::string> id) {
  s.news.insert(s.news.begin(), News{s.week, named(s, text), tone, std::move(id)});
  if (s.news.size() > 40) s.news.pop_back();
}
} // namespace commcap
