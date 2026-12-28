// What a kind of household is like: where it lives and works, and what it cares about. Pure data.
// Today there are twelve kinds, one for each group. Later every household points to one.
#pragma once
#include <array>
#include <string>

namespace commcap {
enum Need { Home, Work, Cost, Health, Learning, Reach, Faith, Rest, More, NEEDS };
extern const std::array<const char *, NEEDS> NEED_NAMES;

struct Profile {
  const char *id, *home, *work;
  int start;                     // households at the start of the game
  double large;                  // children for each household that are usual here
  bool skilled, trained;         // paid for skill on the communist side; used to a better life
  double born;                   // added to the standard of living
  std::array<double, More> care; // how much each need weighs. A better life has its own weight.
  bool owner() const { return is("owner"); }
  bool is(const char *w) const { // asked many times for every household, and most trades differ in the first letter
    const char *a = work;
    while (*a && *a == *w) a++, w++;
    return *a == *w;
  }
};
const Profile &profile(const std::string &id);
} // namespace commcap
