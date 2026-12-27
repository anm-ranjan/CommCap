// Private firms: what they weigh, when they settle, grow, shrink and leave, and what they make each week. Nobody orders them.
// The reasons on the screen are the parts of the sum, never written separately. From js/firms.js and js/rules.js.
#pragma once
#include "state.hpp"
#include "who.hpp"

namespace commcap {
struct Industry {
  const char *id, *name, *firm, *good;
  int jobs;
  double wage, rate, timber; // rate: units one worker makes in a week. timber: used by one worker
  bool skilled;
  std::array<const char *, 2> at; // districts, the best first
};
const Industry *findIndustry(const std::string &id);
struct Weight { double points; std::string why; };
struct Place { double v; std::vector<Weight> bad; std::string why; };
/** What a firm thinks of the town itself, without any gift */
Place place(const State &, const Industry &);
/** Everything a firm weighs. 50 is a firm that neither hopes nor fears. */
std::vector<Weight> weighs(const State &, const Firm &);
std::vector<Weight> millWeighs(const State &);
/** How much surer or less sure a new deal for this product would make its maker. A partner takes this amount each month. */
double dealHelp(const State &, const std::string &good, double amount);
/** Why a hopeful firm does not build yet, or nothing */
std::optional<std::string> waits(const State &, const Firm &);
int jobless(const State &);
/** The lot where a firm would settle, or build a second hall */
std::optional<int> plot(const State &, const std::string &id);
struct Verdict { bool ok; std::optional<double> score; std::string why; };
/** How a firm answers an invitation. pull: none, grant or free. */
Verdict courts(const State &, const std::string &id, const std::string &pull);
/** What the makers of a product can deliver in a month */
double canMake(const State &, const std::string &good);
/** Stock that is not promised to a partner */
double spare(const State &, const std::string &good);
// Once a week
void millConfidence(State &);
double industry(State &); // returns the ships it brings
/** Pays what the employer can afford. The tax goes to the town. */
bool wages(State &, const std::string &from, const Group &, double hands, double wage, By by, const char *why = nullptr);
} // namespace commcap
