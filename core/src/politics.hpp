// The opponent campaigns on what you neglect, and you answer, promise or work in opposition. From js/politics.js.
#pragma once
#include "profile.hpp"
#include "state.hpp"

namespace commcap {
/** The share of a group that would keep the present government */
double share(const State &, const Group &);
double approval(const State &);
/** How many people of this town would keep the present government */
double support(const State &);
/** Support in the streets of the whole country, in percent, and with the party on the communist side */
int streets(const State &);
int backing(const State &);
int votes(const State &);

/** The name of the opponent */
std::string opponent(const State &);
/** How often crises come. lead: weeks of warning. quiet: weeks without a new question. gap: weeks between ordinary questions. */
struct Pace { int lead, quiet, gap; };
Pace paceOf(const State &);
/** Puts a question to the player */
void ask(State &, const std::string &id);
bool asked(const State &, const std::string &id);

struct Fact { const char *t; int w; std::optional<double> from, to; };
struct Failure { std::string id; Need k; double was, now; bool vow; int w; };
/** What answers the opponent in a debate */
std::vector<Fact> debateFacts(State &);
/** What got worse under the opponent, the gravest first */
std::vector<Failure> failures(State &);
/** Why a vote of no confidence cannot be called now, or nothing */
std::optional<std::string> noRecall(const State &);

/** Once a week, after people have made up their minds */
void politics(State &);
struct Answer {
  bool mine = true;                // false: other rules decide about this action
  std::optional<std::string> no;   // why it did not work
};
struct Action { std::string t, id, k; };
/** Your side of the campaign: vow, debate, visit, expose, plank, recall */
Answer actFoe(State &, const Action &);
/** A new government: the opponent's, or yours again */
void change(State &, bool toFoe);
/** After a vote: the winner governs the next term. True when the government changed. */
bool handOver(State &, bool won);
} // namespace commcap
