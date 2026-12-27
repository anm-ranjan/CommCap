// Where each household lives and works. People take a free home near their work, and a job near their home. Nobody is ever assigned by the player.
#pragma once
#include "state.hpp"

namespace commcap {
/** Once the groups have been followed: everybody without a home or a place of work looks for one, and a few move closer to their work */
void findPlaces(State &);
/** Only those without a home look for one. For trying out what a new building would change. */
void findHomes(State &);
/** People at each firm today. On the communist side the player sends them there. */
std::vector<std::pair<std::string, double>> crews(const State &);
/** The way to work in minutes, or nothing without a home or a fixed place of work */
std::optional<double> commute(const State &, const Household &);
/** The lot a household lives on. Emergency homes stand on the ground kept for the park. -1: no home. */
int homeLot(const State &, const Household &);
/** Everything wrong with homes and places of work. Empty when all is well. */
std::vector<std::string> misplaced(const State &);
} // namespace commcap
