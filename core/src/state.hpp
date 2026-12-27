// The state of one game. Fields move here from `rest` as their module is ported.
#pragma once
#include "facts.hpp"
#include "foe.hpp"
#include "json.hpp"
#include "num.hpp"
#include <array>
#include <optional>

namespace commcap {
constexpr int YEAR = 48;
constexpr int GROWN = 18; // age at which a child is an adult
constexpr int STUDY = 4;  // years until a student comes home

/** Everybody who came, went, was born or died. Nobody appears or vanishes outside these counts. */
struct Folk {
  int arrived = 0, left = 0, dead = 0, start = 0, born = 0, came = 0, went = 0, grown = 0, formed = 0, gone = 0, aged = 0, kids = 0;
  static Folk read(const Json &);
  Json write() const;
  Folk operator-(const Folk &) const;
};
struct Group {
  std::string id;
  int n = 0;             // households
  std::vector<int> kids; // children by age
  int out = 0;           // households without work
  double trust = 50, was = 50;
  std::optional<double> mood; // set once it has been measured here
  Json rest;
};
struct Lot { std::string kind, d; int on = 0, up = 0; };
struct Firm { std::string k; int hands = 0; };
struct News { int w = 0; std::string text, tone; std::optional<std::string> id; };
struct Schooling { double basic = 0, trade = 0, high = 0; };
struct Learn {
  std::vector<double> taught, skilled, away;
  Schooling young, adults;
  int shops = 0, n = 0, young0 = 0, formed = 0;
  double known = 0;
};
struct Policy { double primary = 0, trades = 0, university = 0; };

struct State {
  Json rest; // the whole document as it was read. Typed fields below replace theirs when it is written.
  std::string side;
  int week = 0, young = 0;
  int32_t rng = 0;
  Folk folk, folkWas;
  std::optional<Folk> vital;
  std::vector<Group> groups;
  std::vector<Lot> lots;   // read only so far
  std::vector<Firm> firms; // read only so far
  double millLevel = 0, millJobs = 0;
  Policy policy;
  Learn learn;
  Facts facts; // what the needs ask for
  Foe foe;
  int term = 1;
  double party = 0;                  // communist side only
  std::optional<double> over2;       // weeks of crowds at the town hall, communist side only
  std::vector<std::string> building; // plans under way. Read only so far
  std::vector<std::pair<std::string, std::string>> castNow; // who speaks for each group today
  std::vector<std::string> castRetired;
  std::vector<News> news;

  bool plan() const { return side == "plan"; }
  static State read(Json);
  Json write() const;
};

/** Households in the whole town */
int population(const State &);
/** Finished buildings of one kind. Extra floors count too. */
int count(const State &, const std::string &kind, const std::string &district = "");
void say(State &, const std::string &text, const std::string &tone = "note", std::optional<std::string> id = {});
} // namespace commcap
