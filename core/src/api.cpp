// The only door into the core: JSON in, JSON out. The browser, the tests and later Unreal use the same calls.
#include "learning.hpp"
#include "people.hpp"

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
