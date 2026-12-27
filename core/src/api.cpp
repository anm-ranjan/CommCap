// The only door into the core: JSON in, JSON out. The browser, the tests and later Unreal use the same calls.
#include "learning.hpp"
#include "needs.hpp"
#include "people.hpp"
#include "politics.hpp"
#include "wants.hpp"

namespace commcap {
/** Runs a list of calls, one after the other, on one state */
static Json run(const Json &request) {
  State s = State::read(request.at("state"));
  Json results = Json::array();
  for (const auto &c : request.at("calls").items) {
    const std::string &fn = c.at("fn").text();
    Json r;
    if (fn == "arrive" || fn == "leave") {
      Group &g = s.groups.at(c.at("group").integer());
      fn == "arrive" ? arrive(s, g, c.at("k").integer()) : leave(s, g, c.at("k").integer());
    } else if (fn == "learning") learning(s);
    else if (fn == "birthdays") birthdays(s);
    else if (fn == "bills") {
      const Bills b = bills(s);
      r["primary"] = b.primary; r["trades"] = b.trades; r["university"] = b.university;
    } else if (fn == "needs") {
      r = Json::array();
      for (const auto &g : s.groups) r.items.push_back(needs(s, g).write());
    } else if (fn == "measure") measure(s);
    else if (fn == "gini") r = gini(s);
    else if (fn == "driving") r = driving(s);
    else if (fn == "politics") politics(s);
    else if (fn == "votes") r = votes(s);
    else if (fn == "noRecall") { if (const auto no = noRecall(s)) r = *no; }
    else if (fn == "handOver") r = handOver(s, c.at("won").flag);
    else if (fn == "facts") {
      r = Json::array();
      for (const auto &f : debateFacts(s)) {
        Json x = Json::object();
        x["t"] = f.t; x["w"] = f.w;
        if (f.from) x["from"] = *f.from, x["to"] = *f.to;
        r.items.push_back(std::move(x));
      }
    } else if (fn == "failures") {
      r = Json::array();
      for (const auto &f : failures(s)) {
        Json x = Json::object();
        x["id"] = f.id; x["k"] = NEED_NAMES[f.k]; x["was"] = f.was; x["now"] = f.now; x["vow"] = f.vow; x["w"] = f.w;
        r.items.push_back(std::move(x));
      }
    } else if (fn == "act") {
      const Json &a = c.at("a"), *id = a.find("id"), *k = a.find("k");
      const Answer x = actFoe(s, {a.at("t").text(), id ? id->text() : "", k ? k->text() : ""});
      if (!x.mine) r = "not mine";
      else if (x.no) r = *x.no;
    } else throw std::runtime_error("unknown call: " + fn);
    results.items.push_back(std::move(r));
  }
  Json out = Json::object();
  out["state"] = s.write();
  out["results"] = std::move(results);
  return out;
}
} // namespace commcap

/** The answer stays valid until the next call. Errors come back as {"error": "..."}. */
extern "C" const char *commcap_run(const char *request) {
  static std::string answer;
  try {
    answer = commcap::run(commcap::Json::parse(request)).dump();
  } catch (const std::exception &e) {
    commcap::Json j = commcap::Json::object();
    j["error"] = std::string(e.what());
    answer = j.dump();
  }
  return answer.c_str();
}
