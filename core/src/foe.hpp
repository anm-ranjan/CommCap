// What the state remembers about the opponent
#pragma once
#include "json.hpp"
#include <map>
#include <optional>

namespace commcap {
struct Subject { std::string id, k; };
struct Focus { std::string id, k, why; double v = 0; int since = 0; };
/** v and by are set once you govern and the promise is due */
struct Vow { std::string id, k; std::optional<double> v; std::optional<int> by; };
struct Record { double from = 0, to = 0, years = 0; };
/** Every need as it was when the present government began */
struct Snapshot {
  std::map<std::string, double> trust;
  std::map<std::string, std::map<std::string, double>> v;
  double approval = 0;
};
struct Foe {
  std::string k;
  bool power = false; // true while the opponent governs
  int since = 0, rest = 0, quiet = 0, debated = -99, broken = 0, busy = 0;
  std::map<std::string, double> pull; // support the challenger has won in each group
  double inner = 0;                   // the same inside the party
  std::optional<Focus> focus, last;
  std::vector<Subject> said; // needs the opponent promised to solve
  std::vector<Vow> vows;     // your promises
  std::map<std::string, double> told;
  Snapshot then;
  std::optional<Record> record;
  Json done = Json::array();
  static Foe read(const Json &);
  Json write() const;
};
} // namespace commcap
