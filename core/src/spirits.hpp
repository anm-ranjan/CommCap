// The communist side of joblessness: everybody has a job, but not everybody has work. Hours without anything to do, money without use and tiredness
// lead to drinking, and the state sells the spirits itself. The design is in docs/unemployment.md. Only with households.
#pragma once
#include "state.hpp"

namespace commcap {
/** What keeps people at a firm standing around this week. lacking: firms without their material. bricksWait: every building site waits for something */
void standStill(State &, const std::vector<std::pair<std::string, double>> &hands, const std::vector<std::string> &lacking, bool bricksWait);
/** The share of the hours at a firm in which there is nothing to do, 0 to 1 */
double still(const State &, const std::string &firm);
/** Why a household drinks. Each part from 0 up. habit: what people drink anyway */
struct Thirst { double habit = 0, idle = 0, money = 0, tired = 0; double all() const { return habit + idle + money + tired; } const char *most() const; };
Thirst thirst(const State &, const Household &);
/** What the state sells and what is drunk at a price, compared with 8. People make part of what they no longer buy at home. */
double bought(double price);
double drunk(double price);
/** One week: the state sells spirits, and drinking wears people down or lets go of them */
void drinks(State &);
/** The part of their work that people at a firm lose through drinking, 0 to 1 */
double hangover(const State &, const std::string &firm);
/** More goes through the hidden trade when spirits are dear */
double moonshine(const State &);
/** Doctors with time help people out of it. 1 when there are just enough of them. In hardship.cpp. */
double healing(const State &);
} // namespace commcap
