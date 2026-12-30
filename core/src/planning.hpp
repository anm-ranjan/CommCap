// The communist side: people sent where they are needed, targets and what managers write down, queues, worn machines and the party. From js/planned.js.
#pragma once
#include "politics.hpp"
#include "state.hpp"

namespace commcap {
/** People in one state firm, from the list hands() gives */
double crew(const std::vector<std::pair<std::string, double>> &hands, const std::string &firm);
/** How many more people the state shops need to hand out everything that people want to buy */
double shopsLack(const State &);
/** How hard people work, and what the machines still give. About 1. */
double effort(State &, const std::string &firm);
double fit(const State &, const std::string &firm);
/** Whether a firm stands in this town */
bool exists(const State &, const std::string &firm);
/** How many people a firm can use */
double places(const State &, const std::string &firm);
Boss newBoss(State &);
/** The firm whose manager lies most, or nothing */
std::string liar(const State &);
void party(State &, double v);
void setWages(State &);
/** Decisions only this side has. Nothing: ask the shared rules. */
std::optional<std::optional<std::string>> actPlan(State &, const Json &action);
/** One week */
void stepPlan(State &);
} // namespace commcap
