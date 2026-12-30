// The state of one game. Fields move here from `rest` as their module is ported.
#pragma once
#include "economy.hpp"
#include "facts.hpp"
#include "foe.hpp"
#include "households.hpp"
#include "json.hpp"
#include "local.hpp"
#include "num.hpp"
#include "roads.hpp"
#include "stores.hpp"
#include <array>
#include <optional>

namespace commcap {
constexpr int YEAR = 48, TERM = 8 * YEAR;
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
  std::optional<int> serv; // households in small businesses. Missing until the first week
  std::optional<double> mood; // set once it has been measured here
  Json rest;
};
struct Lot {
  int id = 0;
  std::string kind, d;
  int on = 0;                  // the week it was finished. 0: free land
  std::optional<int> up, rise; // floors added, and weeks until private builders finish
  Json raw;
  bool low = false;            // it floods first
  std::optional<double> worth; // of the place, against the average home. Capitalist side only, see site.hpp
  std::string as;              // new land that is still closed: what the plot is for. Its kind is "taken" until then.
  bool land = false;           // at the edge, see land.hpp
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
  double skill = 1, need = 0;  // need: pieces the mill could sell in a week
  std::optional<double> grip;  // how firmly foreign cloth holds the market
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

/** Families on the way. gate: how you answered, open, room or shut */
struct Wave { std::string k; int n = 0, left = 0, came = 0, at = 0; std::optional<std::string> gate; bool asked = false; };
/** When the next wave may come, and how many had arrived at each of the last eight quarters */
struct Flow { int next = 0; std::vector<int> h; Json last; };
/** Parts of a household that are not a whole one yet */
struct Due { double wed = 0, go = 0, old = 0, retire = 0; Numbers born; };
struct Boss { std::string name; double skill = 1, honest = 1; int since = 0; };
/** What a state firm made, what its manager wrote down, and the target */
struct Report { double rest = 0, made = 0, said = 0, goal = 0; };
/** Hours at a firm in which there is nothing to do, and the main reason: jam, room, goods, site or power */
struct Still { double share = 0; std::string why; };
/** Only the communist side has this */
struct Planned {
  double printed = 0, bricksOut = 0, landed = 0, black = 0, stale = 0;
  int reformAt = -99;
  Numbers book, seen; // what the books say is in store, and when somebody last counted
  std::vector<std::pair<std::string, Report>> last;
  std::map<std::string, Boss> bosses;
  std::map<std::string, Still> still; // only with households
  Report *report(const std::string &k) { for (auto &l : last) if (l.first == k) return &l.second; return nullptr; }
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
  Json over;                         // how the vote went, or null while the term lasts
  double kilnJobs = 0, portJobs = 0, portTraffic = 0;
  bool relief = false, stake = false, pledged = false; // the mill pays less tax, the town owns part of it, the harbour is pledged to lenders
  int hard = 0;                      // how often people were left alone
  Due due;
  Flow flow;
  std::optional<Planned> planned;
  std::string pace;                  // how often crises come
  int seq = 1, nextAsk = 0;
  std::vector<std::pair<std::string, int>> fate; // the crises of this term, and their weeks
  std::optional<Wave> wave;
  std::vector<Json> logged;          // decisions made here, added to the log when the state is written
  std::vector<std::pair<std::string, std::string>> castNow; // who speaks for each group today
  std::vector<std::string> castRetired;
  std::vector<News> news;
  std::optional<Households> houses;  // missing until the groups have been split
  std::optional<Stores> stores;      // where the goods lie. Missing without households or streets.
  std::optional<Local> local;        // prices of its own. Missing in a town that is alone.
  std::optional<Map> map;            // the streets. Without them nobody has an address.

  bool plan() const { return side == "plan"; }
  Group &group(const std::string &id) { for (auto &g : groups) if (g.id == id) return g; throw std::runtime_error("unknown group: " + id); }
  const Group &group(const std::string &id) const { return const_cast<State *>(this)->group(id); }
  Lot *lot(int id) { if (id >= 0 && id < static_cast<int>(lots.size()) && lots[id].id == id) return &lots[id]; for (auto &l : lots) if (l.id == id) return &l; return nullptr; }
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
