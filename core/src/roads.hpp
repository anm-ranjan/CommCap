// The streets of the town as whole steps of about three metres, and how long people need along them.
// The map comes from roadMap() in js/town.js. It never changes during a game.
#pragma once
#include "json.hpp"
#include <map>
#include <string>
#include <vector>

namespace commcap {
struct State;
struct Map {
  struct Road { int parent, from, steps; };  // it leaves the parent at this step. Road 0 is the harbour road, road 1 crosses the river.
  struct Spot { int road, at; };             // where a lot meets its street
  std::vector<Road> roads;
  std::vector<Spot> lots;                    // by the number of the lot
  int bank0 = 0, bank1 = 0;                  // the last steps of road 1 on both sides of the river
  struct Rail { std::string d; int road, to; }; // a tram line to the new land of a district runs on this road from its beginning to this step
  std::vector<Rail> rails;
  static Map read(const Json &);
};
struct Way {
  int steps = 0, main = 0, water = 0;        // main: the part on roads 0 and 1. water: the part over the river
  std::map<std::string, int> line;           // the part beside each line to new land, whether it runs yet or not
};
/** The way between two lots. There is only one, because no streets form a circle. */
Way wayBetween(const Map &, int lotA, int lotB);
/** The same between two places on the streets */
Way wayBetween(const Map &, Map::Spot, Map::Spot);
/** Minutes from a lot to a place on the streets */
double minutesTo(const State &, int lot, Map::Spot);
/** Minutes from door to door today: on foot, by tram on a long way, with a change where a line to new land begins, and by ferry while there is no bridge */
double minutes(const State &, int lotA, int lotB);
/** The same without any tram: who shops where, and which street a family belongs to */
double onFoot(const State &, int lotA, int lotB);
} // namespace commcap
