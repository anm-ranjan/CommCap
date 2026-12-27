#include "economy.hpp"

namespace commcap {
namespace {
double num(const Json &j, const char *k, double or_ = 0) {
  const Json *x = j.find(k);
  return x && x->type == Json::Type::Number ? x->num : or_;
}
int whole(const Json &j, const char *k, int or_ = 0) {
  const Json *x = j.find(k);
  return x && !x->isNull() ? x->integer() : or_;
}
std::string word(const Json &j, const char *k) {
  const Json *x = j.find(k);
  return x && x->type == Json::Type::String ? x->str : "";
}
bool flag(const Json &j, const char *k) {
  const Json *x = j.find(k);
  return x && !x->isNull() && !(x->type == Json::Type::Bool && !x->flag) && !(x->type == Json::Type::Number && x->num == 0);
}
Numbers table(const Json &j, const char *k) {
  Numbers out;
  if (const Json *t = j.find(k)) for (const auto &m : t->members) if (m.second.type == Json::Type::Number) out[m.first] = m.second.num;
  return out;
}
void put(Json &j, const char *k, const Numbers &t) { for (const auto &x : t) j[k][x.first] = x.second; }
} // namespace

Condition Condition::read(const Json &j) {
  Condition c{word(j, "k"), word(j, "plan"), word(j, "d"), {}, {}, num(j, "n"), j};
  if (const Json *x = j.find("max"); x && !x->isNull()) c.max = x->number();
  if (const Json *x = j.find("min"); x && !x->isNull()) c.min = x->number();
  return c;
}
Economy Economy::read(const Json &j) {
  Economy e;
  e.money = table(j, "money");
  e.goods = table(j, "goods");
  e.made = table(j, "made");
  e.used = table(j, "used");
  e.own = table(j, "own");
  e.flows = table(j.at("stat"), "flows");
  e.told = table(j, "told");
  e.heat = table(j, "heat");
  e.quote = table(j, "quote");
  e.depend = table(j, "depend");
  e.home = table(j, "home");
  if (const Json *x = j.find("fx"); x && !x->isNull()) e.fx = x->number();
  e.world = num(j, "world", 1);
  e.workLeft = num(j.at("build"), "work");
  e.credit = num(j, "credit");
  e.missed = num(j, "missed");
  e.frozen = whole(j, "frozen");
  e.lastAsk = whole(j, "lastAsk", -99);
  for (const auto &x : j.at("loans").items) {
    Loan l{x.at("who").text(), num(x, "left"), num(x, "first"), num(x, "rate"), num(x, "weeks"), whole(x, "start"), whole(x, "next"), {}, {}, flag(x, "broke"), x};
    for (const auto &p : x.at("open").items) {
      Part part{num(p, "a"), {}, p};
      if (const Json *c = p.find("c"); c && !c->isNull()) part.c = Condition::read(*c);
      l.open.push_back(std::move(part));
    }
    if (const Json *kept = x.find("kept")) for (const auto &c : kept->items) l.kept.push_back(Condition::read(c));
    e.loans.push_back(std::move(l));
  }
  for (const auto &m : j.at("px").members) e.prices.push_back({m.first, num(m.second, "d", 1), whole(m.second, "bust"), whole(m.second, "boom"), m.second.at("h").numbers()});
  for (const auto &x : j.at("orders").items) e.orders.push_back({x.at("g").text(), x.at("n").integer(), x.at("w").integer()});
  for (const auto &x : j.at("deals").items) e.deals.push_back({word(x, "who"), word(x, "good"), word(x, "give"), word(x, "offer"), num(x, "amount"), num(x, "size"), num(x, "price"), num(x, "left"), {}, {}, x});
  for (size_t i = 0; i < e.deals.size(); i++) {
    const Json &x = j.at("deals").items[i];
    if (const Json *c = x.find("cap"); c && !c->isNull()) e.deals[i].cap = c->number();
    if (const Json *c = x.find("ship"); c && !c->isNull()) e.deals[i].ship = c->integer();
  }
  if (const Json *x = j.find("promised"); x && !x->isNull()) e.promised = x->number();
  e.trust = table(j, "trust");
  for (const auto &m : j.at("shut").members) e.shut[m.first] = m.second.number();
  e.burnt = table(j, "burnt");
  e.aid = num(j, "aid");
  e.buildJobs = num(j.at("build"), "jobs");
  e.buildPace = num(j, "buildPace", 1);
  for (const auto &m : j.at("wants").members) e.wants[m.first] = m.second.text();
  e.taken = table(j.at("rival"), "taken");
  e.asks = j.at("asks");
  e.dept = flag(j.at("policy"), "dept");
  for (const auto &m : j.at("sell").members) e.sell[m.first] = flag(j.at("sell"), m.first.c_str());
  for (const auto &m : j.at("sells").members) e.sells.emplace_back(m.first, m.second.texts());
  for (const auto &m : j.at("likes").members) e.likes[m.first] = m.second.texts();
  for (const auto &m : j.at("walls").members) e.walls.emplace_back(m.first, m.second.number());
  e.ask = j.at("ask");
  if (const Json *t = j.find("todo")) e.todo = *t, e.hadTodo = true;
  e.stalls = flag(j.at("policy"), "stalls");
  if (const Json *b = j.find("bank"); b && !b->isNull()) {
    Bank k{num(*b, "credit"), num(*b, "mood", 50), num(*b, "land", 1), num(*b, "held"), num(*b, "saved"), num(*b, "lend"), whole(*b, "bust"), num(*b, "hit"), {}, b->at("h").numbers()};
    if (const Json *p = b->find("pulled")) k.pulled = p->flag;
    e.bank = std::move(k);
  }
  e.mono = num(j, "mono");
  e.law = whole(j, "law");
  e.sued = whole(j, "sued", -99);
  if (const Json *s = j.find("suit"); s && !s->isNull()) e.suit = Suit{s->at("w").integer(), s->at("p").number()};
  if (const Json *s = j.find("serv"); s && !s->isNull()) e.servJobs = num(*s, "jobs"), e.servHands = num(*s, "hands");
  return e;
}

void Economy::write(Json &j) const {
  // Entries can disappear here, so the whole table is written
  const auto whole = [](const char *k, Json &at, const auto &t) { Json x = Json::object(); for (const auto &e : t) x[e.first] = e.second; at[k] = std::move(x); };
  put(j, "money", money);
  put(j, "goods", goods);
  put(j, "made", made);
  put(j, "used", used);
  put(j, "own", own);
  whole("flows", j["stat"], flows);
  whole("taken", j["rival"], taken);
  whole("shut", j, shut);
  put(j, "quote", quote);
  for (const auto &x : wants) j["wants"][x.first] = x.second;
  j["world"] = world;
  j["aid"] = aid;
  if (num(j, "buildPace", 1) != buildPace) j["buildPace"] = buildPace;
  if (hadTodo) j["todo"] = todo;
  put(j, "told", told);
  put(j, "heat", heat);
  put(j, "home", home);
  put(j, "depend", depend);
  put(j, "trust", trust);
  put(j, "burnt", burnt);
  for (const auto &x : sell) j["sell"][x.first] = x.second;
  Json ds = Json::array();
  for (const auto &d : deals) {
    Json x = d.raw;
    x["left"] = d.left;
    if (d.ship) x["ship"] = *d.ship;
    ds.items.push_back(std::move(x));
  }
  j["deals"] = std::move(ds);
  j["promised"] = promised ? Json(*promised) : Json();
  j["asks"] = asks;
  if (stalls != flag(j.at("policy"), "stalls")) j["policy"]["stalls"] = stalls;
  if (dept != flag(j.at("policy"), "dept")) j["policy"]["dept"] = dept;
  j["build"]["jobs"] = buildJobs;
  if (fx) j["fx"] = *fx;
  j["build"]["work"] = workLeft;
  j["credit"] = credit;
  j["missed"] = missed;
  j["frozen"] = frozen;
  j["lastAsk"] = lastAsk;
  Json list = Json::array();
  for (const auto &l : loans) {
    Json x = l.raw, open = Json::array(), kept = Json::array();
    x["left"] = l.left;
    x["first"] = l.first;
    x["rate"] = l.rate;
    x["next"] = l.next;
    for (const auto &p : l.open) open.items.push_back(p.raw);
    for (const auto &c : l.kept) kept.items.push_back(c.raw);
    x["open"] = std::move(open);
    x["kept"] = std::move(kept);
    if (l.broke) x["broke"] = true;
    list.items.push_back(std::move(x));
  }
  j["loans"] = std::move(list);
  for (const auto &p : prices) {
    Json &x = j["px"][p.good];
    x["d"] = p.d;
    x["bust"] = p.bust;
    x["boom"] = p.boom;
    x["h"] = Json::list(p.history);
  }
  Json os = Json::array();
  for (const auto &o : orders) { Json x = Json::object(); x["g"] = o.g; x["n"] = o.n; x["w"] = o.w; os.items.push_back(std::move(x)); }
  j["orders"] = std::move(os);
  for (const auto &x : sells) j["sells"][x.first] = Json::list(x.second);
  for (const auto &x : likes) j["likes"][x.first] = Json::list(x.second);
  for (const auto &x : walls) j["walls"][x.first] = x.second;
  j["ask"] = ask;
  if (!bank) return;
  Json &b = j["bank"];
  b["credit"] = bank->credit;
  b["mood"] = bank->mood;
  b["land"] = bank->land;
  b["held"] = bank->held;
  b["saved"] = bank->saved;
  b["lend"] = bank->lend;
  b["bust"] = bank->bust;
  if (bank->hit != 0) b["hit"] = bank->hit;
  if (bank->pulled) b["pulled"] = *bank->pulled;
  b["h"] = Json::list(bank->history);
  j["mono"] = mono;
  j["law"] = law;
  j["sued"] = sued;
  Json s;
  if (suit) { s = Json::object(); s["w"] = suit->w; s["p"] = suit->p; }
  j["suit"] = std::move(s);
  j["serv"]["jobs"] = servJobs;
  j["serv"]["hands"] = servHands;
}
} // namespace commcap
