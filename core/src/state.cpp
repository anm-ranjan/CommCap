#include "state.hpp"
#include "goods.hpp"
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
  for (const auto &g : j.at("groups").items) s.groups.push_back({g.at("id").text(), g.at("n").integer(), g.at("kids").integers(), g.at("out").integer(), g.at("moved").integer(), maybeInt(g, "firm"), g.at("trust").number(), g.at("was").number(), maybeInt(g, "serv"), {}, g});
  for (const auto &l : j.at("lots").items) {
    const Json *d = l.find("d");
    s.lots.push_back({l.at("id").integer(), l.at("kind").text(), d && !d->isNull() ? d->text() : "", l.at("on").integer(), maybeInt(l, "up"), maybeInt(l, "rise"), l, l.truth("low"), l.find("worth") ? std::optional<double>(l.at("worth").number()) : std::nullopt, l.find("as") ? l.at("as").text() : "", l.truth("land")});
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
  s.mill = {m.at("jobs").number(), m.at("cap").number(), m.at("level").number(), maybe(m, "price").value_or(0), maybe(m, "share").value_or(0), m.find("modern") && m.at("modern").flag, m.at("skill").number(), maybe(m, "need").value_or(0), maybe(m, "grip"), maybe(m, "mood"), maybe(m, "goal"), maybeInt(m, "glad"), maybeInt(m, "sour")};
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
  if (const Json *l = j.find("local")) s.local = Local::read(*l);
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
  s.over = j.at("over");
  s.kilnJobs = j.at("kiln").at("jobs").number();
  s.portJobs = j.at("port").at("jobs").number();
  s.portTraffic = j.at("port").at("traffic").number();
  s.relief = j.truth("relief"), s.stake = j.truth("stake"), s.pledged = j.truth("pledged");
  s.hard = maybeInt(j, "hard").value_or(0);
  const Json &due = j.at("due"), &flow = j.at("flow");
  s.due = {due.at("wed").number(), due.at("go").number(), due.at("old").number(), due.at("retire").number(), {}};
  for (const auto &b : due.at("born").members) s.due.born[b.first] = b.second.number();
  s.flow = {flow.at("next").integer(), flow.at("h").integers(), flow.at("last")};
  if (s.plan()) {
    Planned p{j.at("printed").number(), j.at("bricksOut").number(), j.at("landed").number(), j.at("black").number(), j.at("stale").number(), j.at("reformAt").integer(), {}, {}, {}, {}, {}};
    if (const Json *q = j.find("still")) for (const auto &x : q->members) p.still[x.first] = {x.second.items[0].number(), x.second.items[1].text()};
    for (const auto &x : j.at("book").members) p.book[x.first] = x.second.number();
    for (const auto &x : j.at("seen").members) p.seen[x.first] = x.second.number();
    for (const auto &x : j.at("last").members) p.last.push_back({x.first, {x.second.at("rest").number(), x.second.at("made").number(), x.second.at("said").number(), x.second.at("goal").number()}});
    for (const auto &x : j.at("bosses").members) p.bosses[x.first] = {x.second.at("name").text(), x.second.at("skill").number(), x.second.at("honest").number(), x.second.at("since").integer()};
    s.planned = std::move(p);
  }
  s.pace = j.at("pace").text();
  s.seq = j.at("seq").integer();
  s.nextAsk = j.at("nextAsk").integer();
  for (const auto &x : j.at("plan").items) s.fate.emplace_back(x.at("id").text(), x.at("w").integer());
  if (const Json &w = j.at("wave"); !w.isNull()) {
    s.wave = Wave{w.at("k").text(), w.at("n").integer(), w.at("left").integer(), w.at("came").integer(), w.at("at").integer(), {}, w.truth("asked")};
    if (!w.word("gate").empty()) s.wave->gate = w.word("gate");
  }
  if (const Json *m = j.find("map")) s.map = Map::read(*m);
  if (const Json *h = j.find("households")) s.houses = Households::read(*h);
  if (const Json *x = j.find("stores")) s.stores = Stores::read(*x);
  complete(s);
  if (!s.stores) stock(s); // saved before goods had places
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
    if (g.serv) x["serv"] = *g.serv;
    gs.items.push_back(std::move(x));
  }
  j["groups"] = std::move(gs);
  eco.write(j);
  if (local) j["local"] = local->write();
  j["foe"] = foe.write();
  if (plan()) j["party"] = party, j["over2"] = *over2;
  facts.write(j);
  Json &m = j["mill"];
  m["jobs"] = mill.jobs;
  m["cap"] = mill.cap;
  m["level"] = mill.level;
  m["skill"] = mill.skill;
  m["price"] = mill.price;
  m["share"] = mill.share;
  m["need"] = mill.need;
  set(m, "grip", mill.grip);
  if (mill.modern) m["modern"] = true;
  set(m, "mood", mill.mood);
  set(m, "goal", mill.goal);
  set(m, "glad", mill.glad);
  set(m, "sour", mill.sour);
  Json &ls = j["lots"];
  for (size_t i = 0; i < lots.size(); i++) {
    ls.items[i]["on"] = lots[i].on;
    if (lots[i].land && lots[i].as.empty()) ls.items[i]["kind"] = lots[i].kind, ls.items[i].erase("as");
    set(ls.items[i], "up", lots[i].up);
    set(ls.items[i], "rise", lots[i].rise);
    if (lots[i].worth) ls.items[i]["worth"] = *lots[i].worth;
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
  j["term"] = term;
  j["over"] = over;
  j["kiln"]["jobs"] = kilnJobs;
  j["port"]["jobs"] = portJobs;
  j["port"]["traffic"] = portTraffic;
  j["relief"] = relief, j["stake"] = stake, j["pledged"] = pledged;
  j["hard"] = hard;
  Json list = Json::array(), w, d = Json::object(), fl = Json::object();
  for (const auto &x : fate) { Json e = Json::object(); e["id"] = x.first; e["w"] = x.second; list.items.push_back(std::move(e)); }
  j["plan"] = std::move(list);
  if (wave) {
    w = Json::object();
    w["k"] = wave->k, w["n"] = wave->n, w["left"] = wave->left, w["came"] = wave->came, w["at"] = wave->at;
    w["gate"] = wave->gate ? Json(*wave->gate) : Json();
    w["asked"] = wave->asked;
  }
  j["wave"] = std::move(w);
  d["wed"] = due.wed, d["go"] = due.go, d["old"] = due.old, d["retire"] = due.retire;
  d["born"] = Json::object();
  for (const auto &x : due.born) d["born"][x.first] = x.second;
  j["due"] = std::move(d);
  fl["next"] = flow.next;
  fl["h"] = Json::list(flow.h);
  fl["last"] = flow.last;
  j["flow"] = std::move(fl);
  if (planned) {
    const Planned &p = *planned;
    j["printed"] = p.printed, j["bricksOut"] = p.bricksOut, j["landed"] = p.landed, j["black"] = p.black, j["stale"] = p.stale, j["reformAt"] = p.reformAt;
    for (const auto &[k, t] : {std::pair{"book", &p.book}, {"seen", &p.seen}}) for (const auto &x : *t) j[k][x.first] = x.second;
    for (const auto &x : p.last) { Json r = Json::object(); r["rest"] = x.second.rest, r["made"] = x.second.made, r["said"] = x.second.said, r["goal"] = x.second.goal; j["last"][x.first] = std::move(r); }
    for (const auto &x : p.bosses) { Json b = Json::object(); b["name"] = x.second.name, b["skill"] = x.second.skill, b["honest"] = x.second.honest, b["since"] = x.second.since; j["bosses"][x.first] = std::move(b); }
    if (houses) { Json q = Json::object(); for (const auto &x : p.still) { Json r = Json::array(); r.items = {x.second.share, x.second.why}; q[x.first] = std::move(r); } j["still"] = std::move(q); }
  }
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
  if (houses) j["households"] = houses->write();
  if (stores) j["stores"] = stores->write();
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
