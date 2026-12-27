// Families: children by age, growing up, moving in and out, and the characters who grow old. From js/people.js.
#pragma once
#include "state.hpp"

namespace commcap {
/** Texts use the first names. This puts in whoever holds the place today. */
std::string named(const State &, std::string text);
/** The name a character has at the start. say() puts in whoever holds the place today. */
std::string fullName(const std::string &id);
/** Children from one age up to another */
int kidsOf(const Group &, int from = 0, int to = GROWN);
/** Children of primary school age */
int pupils(const State &);
/** How much a group eats, counted in ordinary households. More children than usual means dearer meals. */
double eats(const Group &);
void arrive(State &, Group &, int k = 1, bool family = true);
void leave(State &, Group &, int k = 1);
/** The trade with the best prospects, or nothing. A trade is full at its first size times factor, plus a few more. */
Group *opening(State &, double factor, double plus = 0);
/** Every eight weeks: births, young couples, retirement and death from old age */
void families(State &);
/** Once a year: everybody gets older, the oldest children grow up, and characters retire, hand over or die */
void birthdays(State &);
} // namespace commcap
