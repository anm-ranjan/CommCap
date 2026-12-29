// Single households. Each has its own purse, needs, mood and trust, and the vote counts them one by one.
// How many work in each trade is still decided for the twelve groups, and the households follow. The design is in docs/households-and-goods.md.
#pragma once
#include "json.hpp"
#include <array>
#include <cstdint>
#include <string>
#include <vector>

namespace commcap {
struct State;
struct Profile;
/** Own: the trade it learned. Factory and Service: a new trade. Other: a new trade without a place in either now. */
enum class Job { Own, Idle, Factory, Service, Other };
constexpr int JOBS = 5;
enum School { Basic = 1, Trade = 2, Degree = 4 }; // what the adults learned, added up

struct Household {
  int id = 0;
  std::string group;     // changes only through join()
  const Profile *kind = nullptr; // the same group, found at once. Asked for many times a week. Never saved.
  Job job = Job::Own;
  int school = 0;
  double savings = 0;    // whole crowns
  bool speaks = false;   // one of the twelve characters lives here. This household never leaves.
  std::vector<int> kids; // their ages
  int home = -1;         // the lot it lives on. -1: none, or an emergency home
  std::string camp;      // the district of its emergency home
  std::string work;      // the firm or trade it works in now. Empty: none
  int at = -1;           // the lot where it works. -1: no fixed place
  double trust = 50, mood = 50;
  double level = 0;      // the standard of living it is used to
  double owes = 0;       // rent it could not pay, capitalist side only
  int barred = 0;        // weeks until an owner lets to it again, after it lost its home
  int weeks = 0;         // without work, in one piece until now
  double worn = 0;       // how far that has worn it down, 0 to 100. See hardship.hpp
  int with = 0, guest = 0; // the family a pensioner lives with, and the pensioner who lives with a family. 0: nobody. See kin.hpp
  int care = 0;          // a pensioner in a home for the old, in rented rooms on the lot 'home'. 1: run by the state, 2: private
  double nest = 0;       // whole crowns put aside for old age, in the purse 'nest'
  bool leaves = false;   // it goes this week. Never saved.
  void join(const std::string &id);
};
struct Households {
  int32_t rng = 0;       // their own dice, so that the rest of the game stays the same
  int last = 0;          // the highest number given so far
  std::vector<Household> list;
  static Households read(const Json &);
  Json write() const;
};
/** Turns the groups into households. Works for a new game and for any saved one. */
void split(State &);
/** Lets families come, leave, retire and change work, until all totals match the groups again */
void follow(State &);
/** All children are a year older, and the grown ones leave the list */
void olderKids(State &);
/** Everything that does not add up. Empty when all is well. */
std::vector<std::string> mismatches(const State &);
} // namespace commcap
