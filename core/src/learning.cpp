#include "learning.hpp"
#include "people.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr int FROM = 6, TO = 14;       // ages at the primary school
constexpr double SERVES_SCHOOL = 60;   // children one school has room for
constexpr int SHOP_GRADS = 4, SHOP_FROM = 15;
const std::array<std::string, 8> SHOPS = {"a workshop for ship instruments", "a printing house", "a workshop for electric lamps", "a laboratory for paints and dyes", "a clockmaker", "a drawing office for machines", "a workshop for radios", "a maker of medicines"};

/** What a budget buys. Above 100% it still helps, but less. */
double buys(double p) { return p <= 100 ? p / 100 : 1 + (p - 100) * 0.002; }
double needsTrained(const std::string &firm) {
  return firm == "engines" ? 0.6 : firm == "furniture" ? 0.25 : firm == "cannery" ? 0.1 : firm == "appliances" ? 0.35 : throw std::runtime_error("unknown firm: " + firm);
}
constexpr double Schooling::*KINDS[] = {&Schooling::basic, &Schooling::trade, &Schooling::high};
} // namespace

double training(const State &s) { return count(s, "vocational") ? buys(s.facts.rule("trades")) : 0; }
double trained(const State &s) { return s.learn.adults.trade; }
double skillFit(const State &s) { return clamp(trained(s) / wanted(s), 0, 1); }
double engineFit(const State &s) { return 0.4 + 0.6 * skillFit(s); }
double loomFit(const State &s) { return 0.25 + 0.75 * skillFit(s); }
double reading(const State &s) { return clamp(0.8 + 0.285 * basic(s), 0.8, 1.06); }
double ideas(const State &s) { return 0.1 * std::min(1.0, s.learn.adults.high / 40); }
double care(const State &s) { return buys(s.facts.rule("primary")); }
double seats(const State &s) { return std::min(1.0, (count(s, "school") * SERVES_SCHOOL) / std::max(1, pupils(s))); }
double lessons(const State &s) { return seats(s) * care(s); }
double basic(const State &s) { return clamp(s.learn.adults.basic / population(s), 0, 1); }

Bills bills(const State &s) {
  const double p = s.plan() ? 150 : 400, t = s.plan() ? 180 : 460, u = s.plan() ? 170 : 420;
  return {(count(s, "school") * p * s.facts.rule("primary")) / 100, count(s, "vocational") ? (t * s.facts.rule("trades")) / 100 : 0, (u * s.facts.rule("university")) / 100};
}
double wanted(const State &s) {
  double hands = 0;
  for (const auto &f : s.firms) hands += f.hands * needsTrained(f.k);
  return 10 + (s.mill.level * 11 * s.mill.jobs) / 82 + hands;
}
int shopRoom(const State &s) {
  const Schooling &a = s.learn.adults;
  return static_cast<int>(clamp(std::floor(std::min((a.high - SHOP_FROM) / SHOP_GRADS, (a.trade - 0.7 * wanted(s)) / 6)), 0, SHOPS.size()));
}
void learning(State &s) {
  Learn &l = s.learn;
  Schooling &a = l.adults, &y = l.young;
  const int n = population(s);
  const double q = lessons(s) / ((TO - FROM) * YEAR), v = training(s);
  for (int i = FROM; i < TO; i++) l.taught[i] = std::min(1.0, l.taught[i] + q);
  for (int i = 15; i < GROWN; i++) l.skilled[i] = std::min(0.8, l.skilled[i] + (v * (0.35 + 0.65 * l.taught[i]) * 0.65) / (3 * YEAR));
  // Couples who found a home bring their schooling along, and so do those who leave
  const int formed = s.folk.formed - l.formed, gone = l.young0 - s.young;
  if (gone > 0) {
    const double part = std::min(1.0, static_cast<double>(gone) / l.young0);
    for (const auto k : KINDS) {
      if (formed) a.*k += (formed * y.*k) / l.young0;
      y.*k *= 1 - part;
    }
  }
  const int other = n - l.n - formed;
  if (other < 0) for (const auto k : KINDS) a.*k *= std::max(0.0, 1 + static_cast<double>(other) / l.n);
  else {
    a.basic += other * 0.5;
    a.trade += other * 0.08;
  }
  // Knowledge retires with people, and evening courses train a few adults every year
  a.trade += (a.trade < n * 0.5 ? v * 0.035 : 0) - (a.trade * 0.025) / YEAR;
  a.high -= (a.high * 0.025) / YEAR;
  for (const auto k : KINDS) a.*k = clamp(a.*k, 0, n);
  l.n = n;
  l.young0 = s.young;
  l.formed = s.folk.formed;
  if (s.plan() || s.week % 12 != 4) return;
  const int can = shopRoom(s);
  if (can > l.shops) {
    say(s, "Two graduates have opened " + SHOPS[l.shops] + ". It sells abroad and needs six trained households.", "good");
    l.shops++;
  } else if (can < l.shops - 1) {
    l.shops--;
    const bool few = a.high - SHOP_FROM < SHOP_GRADS * l.shops;
    say(s, "A " + SHOPS[l.shops].substr(2) + " has closed. " + (few ? "Too few graduates are left to run it" : "It could not find trained people") + ".", "bad");
  }
}
void schoolYear(State &s, int up) {
  Learn &l = s.learn;
  constexpr int top = GROWN - 1;
  const double go = up * 0.3 * std::min(1.0, s.facts.rule("university") / 100) * l.taught[top];
  l.known += (l.taught[top] - l.known) * 0.25;
  l.young.basic += up * l.taught[top];
  l.young.trade += up * l.skilled[top];
  l.young0 += up;
  const double home = l.away.front() * 0.8; // some never come home
  l.away.erase(l.away.begin());
  l.adults.high += home;
  const int back = roundInt(home);
  if (back >= 1)
    say(s, std::to_string(back) + (back == 1 ? " student has" : " students have") + " come home with a degree. " + (s.plan() ? "State firms want them as managers." : "They look for investors and trained hands."), "good");
  l.away.push_back(go);
  for (auto *a : {&l.taught, &l.skilled}) {
    a->pop_back();
    a->insert(a->begin(), 0);
  }
}
} // namespace commcap
