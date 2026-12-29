// Money put aside for old age, and the private home for the old that it can pay for. Capitalist side only. The decisions are in docs/old-age.md.
// The money lies in the purse "nest", and every household knows its share: Household::nest.
#pragma once
#include "state.hpp"

namespace commcap {
/** One week: people with work and money to spare put some aside, pensioners get some back, and residents of private homes pay for them */
void oldAgeSavings(State &);
/** Somebody has just stopped working. What they saved is put aside, so that it lasts for years. */
void stopWork(State &, Household &);
/** What a pensioner gets back in an ordinary week */
double fromNest(const Household &);
/** Rich enough to pay for a private home for a year. The wealthy never use a state-run home. */
bool wealthy(const State &, const Household &);
/** Who moves into a private home this week, and who has run out of money. Before homes are given out. */
void privateHomes(State &);
/** Now and then an owner retires, and grown children take over a business */
void ownersRetire(State &, Group &old);
} // namespace commcap
