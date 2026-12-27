// Single households. For now they follow the twelve groups: after every week and every decision their totals are the same.
// Homes, ways to work, needs, trust and mood of their own come next. The design is in docs/households-and-goods.md.
#pragma once
#include "json.hpp"
#include <array>
#include <cstdint>
#include <string>
#include <vector>

namespace commcap {
struct State;
/** Own: the trade it learned. Factory and Service: a new trade. Other: a new trade without a place in either now. */
enum class Job { Own, Idle, Factory, Service, Other };
constexpr int JOBS = 5;
enum School { Basic = 1, Trade = 2, Degree = 4 }; // what the adults learned, added up

struct Household {
  int id = 0;
  std::string group;
  Job job = Job::Own;
  int school = 0;
  double savings = 0;    // whole crowns
  bool speaks = false;   // one of the twelve characters lives here. This household never leaves.
  std::vector<int> kids; // their ages
  int home = -1;         // the lot it lives on. -1: none, or an emergency home
  std::string camp;      // the district of its emergency home
  std::string work;      // the firm or trade it works in now. Empty: none
  int at = -1;           // the lot where it works. -1: no fixed place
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
/** Lets families come, leave, retire, change work and spend, until all totals match the groups again */
void follow(State &);
/** All children are a year older, and the grown ones leave the list */
void olderKids(State &);
/** Everything that does not add up. Empty when all is well. */
std::vector<std::string> mismatches(const State &);
} // namespace commcap
