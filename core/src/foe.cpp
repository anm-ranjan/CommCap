#include "foe.hpp"

namespace commcap {
namespace {
using Table = std::map<std::string, double>;
Table table(const Json &j) { Table t; for (const auto &m : j.members) t[m.first] = m.second.number(); return t; }
Json table(const Table &t) { Json j = Json::object(); for (const auto &x : t) j[x.first] = x.second; return j; }
std::optional<Focus> readFocus(const Json *j) {
  if (!j || j->isNull()) return {};
  return Focus{j->at("id").text(), j->at("k").text(), j->at("why").text(), j->at("v").number(), j->at("since").integer()};
}
Json writeFocus(const Focus &f) { Json j = Json::object(); j["id"] = f.id; j["k"] = f.k; j["why"] = f.why; j["v"] = f.v; j["since"] = f.since; return j; }
} // namespace

Foe Foe::read(const Json &j) {
  Foe f;
  f.k = j.at("k").text();
  f.power = j.at("power").flag;
  f.since = j.at("since").integer();
  f.rest = j.at("rest").integer();
  f.quiet = j.at("quiet").integer();
  f.debated = j.at("debated").integer();
  f.broken = j.at("broken").integer();
  f.busy = j.at("busy").integer();
  f.pull = table(j.at("pull"));
  f.inner = j.at("inner").number();
  f.focus = readFocus(j.find("focus"));
  f.last = readFocus(j.find("last"));
  for (const auto &x : j.at("said").items) f.said.push_back({x.at("id").text(), x.at("k").text()});
  for (const auto &x : j.at("vows").items) {
    Vow w{x.at("id").text(), x.at("k").text(), {}, {}};
    if (const Json *v = x.find("v")) w.v = v->number();
    if (const Json *by = x.find("by")) w.by = by->integer();
    f.vows.push_back(std::move(w));
  }
  f.told = table(j.at("told"));
  const Json &t = j.at("then");
  f.then.trust = table(t.at("trust"));
  for (const auto &m : t.at("v").members) f.then.v[m.first] = table(m.second);
  f.then.approval = t.at("approval").number();
  if (const Json &r = j.at("record"); !r.isNull()) f.record = Record{r.at("from").number(), r.at("to").number(), r.at("years").number()};
  f.done = j.at("done");
  return f;
}
Json Foe::write() const {
  Json j = Json::object();
  j["k"] = k;
  j["power"] = power;
  j["since"] = since;
  j["rest"] = rest;
  j["quiet"] = quiet;
  j["debated"] = debated;
  j["broken"] = broken;
  j["busy"] = busy;
  j["pull"] = table(pull);
  j["inner"] = inner;
  j["focus"] = focus ? writeFocus(*focus) : Json();
  if (last) j["last"] = writeFocus(*last);
  Json s = Json::array(), v = Json::array();
  for (const auto &x : said) { Json o = Json::object(); o["id"] = x.id; o["k"] = x.k; s.items.push_back(std::move(o)); }
  for (const auto &x : vows) {
    Json o = Json::object();
    o["id"] = x.id; o["k"] = x.k;
    if (x.v) o["v"] = *x.v;
    if (x.by) o["by"] = *x.by;
    v.items.push_back(std::move(o));
  }
  j["said"] = std::move(s);
  j["vows"] = std::move(v);
  j["told"] = table(told);
  Json t = Json::object(), all = Json::object();
  t["trust"] = table(then.trust);
  for (const auto &x : then.v) all[x.first] = table(x.second);
  t["v"] = std::move(all);
  t["approval"] = then.approval;
  j["then"] = std::move(t);
  Json r;
  if (record) { r = Json::object(); r["from"] = record->from; r["to"] = record->to; r["years"] = record->years; }
  j["record"] = std::move(r);
  j["done"] = done;
  return j;
}
} // namespace commcap
