// The state of one game. Fields move here from `rest` as their module is ported.
#pragma once
#include "economy.hpp"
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
  int moved = 0;         // households who left their old trade
  std::optional<int> firm; // those of them who work in a factory now. Missing until the first week
  double trust = 50, was = 50;
  double serv = 0;       // households in small businesses
  std::optional<double> mood; // set once it has been measured here
  Json rest;
};
struct Lot {
  int id = 0;
  std::string kind, d;
  int on = 0;                  // the week it was finished. 0: free land
  std::optional<int> up, rise; // floors added, and weeks until private builders finish
  Json raw;
  int floors() const { return up.value_or(0); }
};
/** A factory. The part from mood on belongs to private firms only. */
struct Firm {
  std::string k;
  int lot = -1, size = 1, want = 0, hands = 0, low = 0, leaves = 0, grow = 0, free = 0;
  double rest = 0;             // a part of a piece that is not finished yet
  bool stake = false, gone = false;
  std::optional<double> born, mood, goal, cushion;
  std::optional<int> glad, sour, built;
  std::optional<bool> sad;     // it leaves because it lost hope
  Json raw;
};
struct Mill {
  double jobs = 0, cap = 0, level = 0, price = 0, share = 0;
  bool modern = false;
  std::optional<double> mood, goal;
  std::optional<int> glad, sour;
};
/** Public works. Paid in four parts; done counts the finished parts. */
struct Project {
  int id = -1;
  std::string plan, d, bid;
  int lot = -1, paid = 0;
  double done = 0;
  std::vector<double> parts;
  std::optional<std::string> wait; // what the site waits for
  Json raw;
};
struct News { int w = 0; std::string text, tone; std::optional<std::string> id; };
struct Schooling { double basic = 0, trade = 0, high = 0; };
struct Learn {
  std::vector<double> taught, skilled, away;
  Schooling young, adults;
  int shops = 0, n = 0, young0 = 0, formed = 0;
  double known = 0;
};

struct State {
  Json rest; // the whole document as it was read. Typed fields below replace theirs when it is written.
  std::string side;
  int week = 0, young = 0;
  int32_t rng = 0;
  Folk folk, folkWas;
  std::optional<Folk> vital;
  std::vector<Group> groups;
  std::vector<Lot> lots;
  std::vector<Firm> firms;
  Mill mill;
  std::vector<Project> projects;
  Learn learn;
  Facts facts; // what the needs ask for
  Economy eco;
  Foe foe;
  int term = 1;
  double party = 0;                  // communist side only
  std::optional<double> over2;       // weeks of crowds at the town hall, communist side only
  bool over = false;                 // the vote is counted
  std::string pace;                  // how often crises come
  int seq = 1, nextAsk = 0;
  std::vector<std::pair<std::string, int>> fate; // the crises of this term, and their weeks
  Json wave;                         // families on the way, or null
  std::vector<Json> logged;          // decisions made here, added to the log when the state is written
  std::vector<std::pair<std::string, std::string>> castNow; // who speaks for each group today
  std::vector<std::string> castRetired;
  std::vector<News> news;

  bool plan() const { return side == "plan"; }
  Lot *lot(int id) { for (auto &l : lots) if (l.id == id) return &l; return nullptr; }
  const Lot *lot(int id) const { return const_cast<State *>(this)->lot(id); }
  static State read(Json);
  Json write() const;
};

/** Households in the whole town */
int population(const State &);
/** Finished buildings of one kind. Extra floors count too. */
int count(const State &, const std::string &kind, const std::string &district = "");
void say(State &, const std::string &text, const std::string &tone = "note", std::optional<std::string> id = {});
} // namespace commcap
