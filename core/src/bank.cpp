#include "bank.hpp"
#include "street.hpp"
#include "ledger.hpp"
#include "wants.hpp"
#include <algorithm>

namespace commcap {
namespace {
constexpr double WAGE = 42;                                                   // in small businesses
constexpr int SHOP_HANDS = 6, SHOP_EARNS = 104, SHOP_EXTRA = 22;              // workshops of graduates, each week and household
constexpr int LAW_COST = 4000, LAW_WAIT = 28, SUE_COST = 3000, COURT = 24;
Bank &theBank(State &s) { if (!s.eco.bank) throw std::runtime_error("this side has no bank"); return *s.eco.bank; }
const Bank &theBank(const State &s) { return *s.eco.bank; }
double workshops(const State &s) { return s.plan() ? 0 : s.learn.shops * SHOP_HANDS; }
/** A crisis: a small bank falls quietly, a large one takes the town with it */
void crash(State &s, double weeks, double land) {
  Bank &b = theBank(s);
  b.hit = clamp(b.credit / 34000, 0.4, 2.2);
  b.bust = roundInt(weeks * b.hit);
  b.mood = 18;
  b.land *= land;
  s.eco.servJobs *= 0.6;
}
} // namespace

double strain(const State &s) {
  const Bank &b = theBank(s);
  return clamp((b.credit / 75000) * (b.land - 0.6) * (1.35 - b.held / 60) * (1 + 0.25 * b.saved), 0, 1);
}
double squeeze(const State &s) {
  const Bank &b = theBank(s);
  return b.bust ? 0 : clamp((s.facts.rule("reserve") - b.held) / 25, 0, 1.4) * clamp((strain(s) - 0.1) * 3, 0, 1);
}
double risk(const State &s) { return std::max(0.0, strain(s) - 0.3) * 0.09 + squeeze(s) * 0.03; }
double chance(const State &s) { return clamp(0.3 + s.eco.mono * 0.75, 0.3, 0.85); }

/** Cafes, tailors, barbers, repairs. They live from what families have left over, and shrink where big shops take the trade. */
void services(State &s) {
  Economy &e = s.eco;
  const double loose = e.stalls ? 1.35 : 1;
  double got = 0;
  got = collect(s, "service", [&](const Who &w) { return std::min(std::max(0.0, w.money - w.n * 110) * 0.012, w.n * 3.0) * loose * (1 - e.mono * 0.5) * (w.h ? 1 - 0.5 * shuttered(s, *w.h) : 1); }); // half of what a closed shutter kept from them is spent elsewhere
  // Workshops of graduates sell abroad and pay more. Part of what they earn goes to the town.
  const double shops = std::min(workshops(s), e.servHands);
  pay(s, "abroad", "service", shops * SHOP_EARNS);
  pay(s, "service", "state", shops * SHOP_EARNS * 0.2, "Tax on workshops");
  if (shops != 0) for (const auto &g : s.groups) if (g.serv.value_or(0)) pay(s, "service", g.id, (shops * SHOP_EXTRA * *g.serv) / e.servHands, nullptr, By::Service);
  got += workshops(s) * WAGE * 1.08;
  e.servJobs += clamp((got + theBank(s).lend * 0.5 + std::max(0.0, e.money.at("service") - 1500) * 0.05) / (WAGE * 1.08) - e.servJobs, -2, 0.5);
  e.servJobs = std::max(0.0, e.servJobs);
  if (e.money.at("service") > 5000) {
    const double x = e.money.at("service") - 5000;
    pay(s, "service", "shop", x * 0.6);
    pay(s, "service", "state", x * 0.2, "Tax on profits");
    pay(s, "service", "yara", x * 0.2);
  }
}

/** Credit grows while everybody is hopeful, land gets dearer, and dear land makes everybody hopeful. Until it does not. */
void bank(State &s) {
  Economy &e = s.eco;
  Bank &b = theBank(s);
  if (b.bust > 0) b.bust--;
  const double reserve = s.facts.rule("reserve"), sq = squeeze(s);
  const bool calm = b.bust == 0;
  const double lend = calm ? jsRound(b.mood / 100 * std::max(0.0, 64 - reserve) / 44 * 900 * (1 + 0.3 * b.saved) * (1 - 0.6 * std::min(1.0, sq))) : 0;
  b.held += clamp(reserve - b.held, -1.5, 0.5);
  if (sq > 0.25) tell(s, "squeeze", "The bank is calling in loans to meet your new rule. Builders stop work, and owners sell land to pay.", "bad", "karel", 40);
  b.lend = lend;
  if (lend != 0) {
    pay(s, "bank", "build", lend * 0.45);
    pay(s, "bank", "shop", lend * 0.3);
    pay(s, "bank", "service", lend * 0.25);
    e.workLeft += lend / 90;
    b.credit += lend;
  }
  const double due = b.credit * (calm ? 0.0075 : 0.014);
  double back = 0;
  for (const auto &[k, f] : {std::pair{"owners", 0.3}, {"shop", 0.3}, {"yara", 0.25}, {"build", 0.15}}) back += pay(s, k, "bank", std::min(std::max(0.0, e.money.at(k) - 1500), due * f));
  b.credit = std::max(0.0, b.credit - back);
  const double goal = calm ? 1 + b.credit / 110000 + (b.mood - 50) / 160 - sq * 0.35 : 0.78, was = b.land;
  b.land += (goal - b.land) * (calm ? 0.035 : 0.09);
  b.mood = clamp(b.mood + (b.land - was) * 60 + (approval(s) - 50) * 0.004 + (next(s.rng) - 0.49) * 1.6 + (e.world < 0.8 ? -0.15 : 0) + (60 - b.mood) * 0.004 - sq * 0.5, 5, 98);
  if (s.week % 4 == 0) {
    b.history.push_back(jsRound(b.land * 100) / 100);
    if (b.history.size() > 48) b.history.erase(b.history.begin());
  }
  if (b.land > 1.08 && calm) { // buyers pay the tax with borrowed money
    const double x = b.credit * 0.009 * std::min(1.0, (b.land - 1.08) * 4);
    pay(s, "bank", "state", x, "Tax on land sales");
    b.credit += jsRound(x) > 0 ? jsRound(x) * 0.5 : 0;
  }
  if (calm && strain(s) > 0.34) {
    const Json *name = s.rest.find("name");
    const std::string town = name && name->type == Json::Type::String && !name->text().empty() ? name->text() : "Port Selwa";
    tell(s, "bubble", "Karel Voss: \"The same plot on the river was sold three times this month.\" The bank in " + town + " may crash. " + (reserve > b.held + 5 ? "Your stricter rule needs some months to work." : "Make it keep more money back, in small steps."), "bad", "karel", 60);
  }
  if (calm && e.ask.isNull() && e.todo.isNull() && s.week - e.lastAsk > 5 && s.week > 60 && next(s.rng) < risk(s)) {
    b.pulled = sq > 0.15;
    ask(s, "bankrun");
  }
}

/** Big firms buy the small ones. Cheap imports slow them down, a law with courts stops them. */
void bigFirms(State &s) {
  Economy &e = s.eco;
  const double tariff = s.facts.rule("tariff");
  const bool held = e.law && s.week >= e.law;
  const double pace = 0.00138 * (held ? 0.25 : 1) * (tariff > 40 ? 1.2 : tariff < 20 ? 0.75 : 1) * (e.stalls ? 0.7 : 1);
  e.mono = clamp(e.mono + pace, 0, 0.9);
  if (e.law == s.week) say(s, "The competition law is in force. You can now take a firm that has grown too large to court.", "good");
  const double x = std::max(0.0, e.mono - 0.25) * e.money.at("shop") * 0.02;
  pay(s, "shop", "yara", std::min(x, std::max(0.0, e.money.at("shop") - 4000)));
  if (e.mono > 0.42) tell(s, "mono", "Ines Falcato: \"Belmonte Stores opened next door and sells below cost. When I am gone, watch the prices.\"", "bad", "ines", 80);
  if (!e.suit || s.week < e.suit->w) return;
  const bool won = next(s.rng) < e.suit->p;
  e.suit.reset();
  e.sued = s.week;
  if (won) {
    e.mono *= 0.4;
    like(s, {"yara"}, -8);
    like(s, {"ines", "tomas", "palesa"}, 5);
    say(s, "The court has split Belmonte Stores into four. Small shops reopen, and prices start to fall.", "good");
  } else {
    like(s, {"ines"}, -4);
    say(s, "The court finds no proof against Belmonte Stores. You may try again in a year.", "bad");
  }
}

void answerBankRun(State &s, int option) {
  Economy &e = s.eco;
  Bank &b = theBank(s);
  if (option == 0) { // rescue the bank. It gambles more afterwards.
    pay(s, "state", "bank", jsRound((5000 + b.credit * 0.5) / 500) * 500, "Bank rescue");
    crash(s, 20, 0.9);
    b.credit *= 0.8;
    b.saved = std::min(3.0, b.saved + 1);
    like(s, {"yara"}, 8);
    like(s, {"themba", "palesa", "amara", "jonah", "tomas", "karel"}, -5 * b.hit);
  } else if (option == 1) { // protect the savings of ordinary people
    const double x = jsRound((3000 + b.credit * 0.25) / 500) * 500, n = population(s);
    for (const auto &g : s.groups) if (g.id != "yara") pay(s, "state", g.id, x * g.n / n, "Savings guaranteed");
    for (const auto &g : s.groups) pay(s, g.id, "bank", e.money.at(g.id) * (g.id == "yara" ? 0.4 : 0.06), nullptr, By::Savings);
    crash(s, 32, 0.8);
    b.credit *= 0.5;
    b.saved = 0;
    like(s, {"yara"}, -8);
    like(s, {"karel", "themba", "palesa", "ines"}, -4 * b.hit);
  } else { // let it fall
    for (const auto &g : s.groups) pay(s, g.id, "bank", e.money.at(g.id) * 0.32, nullptr, By::Savings);
    crash(s, 48, 0.72);
    b.credit *= 0.35;
    b.saved = 0;
    like(s, {}, -8 * b.hit);
    e.mono = std::max(0.1, e.mono - 0.1);
  }
}
void answerGift(State &s, int option) {
  Economy &e = s.eco;
  if (option == 0) {
    pay(s, "yara", "state", std::min(e.money.at("yara"), 9000.0), "Gift from Belmonte Stores");
    e.suit.reset();
    e.sued = s.week;
    like(s, {"yara"}, 8);
    like(s, {"ines", "rosa", "nandi"}, -7);
  } else if (option == 1) like(s, {"yara"}, -3);
  else {
    if (e.suit) e.suit->p = std::min(0.95, e.suit->p + 0.15); // the case may have been dropped since
    like(s, {"yara"}, -12);
    like(s, {"ines", "rosa", "themba", "amara", "palesa"}, 3);
  }
}

static std::optional<std::string> law(State &s) {
  Economy &e = s.eco;
  if (e.law) return "The law is already passed.";
  if (e.money.at("state") < LAW_COST) return "Drafting it and setting up a court costs " + thousands(LAW_COST) + ".";
  pay(s, "state", "rosa", LAW_COST, "Courts");
  e.law = s.week + LAW_WAIT;
  like(s, {"yara"}, -10);
  like(s, {"ines"}, 5);
  say(s, "The council has passed a competition law. It takes seven months until the court can sit.");
  return {};
}
static std::optional<std::string> drop(State &s) {
  if (!s.eco.suit) return "No case is being heard.";
  s.eco.suit.reset();
  s.eco.sued = s.week;
  like(s, {"yara"}, 4);
  like(s, {"ines"}, -4);
  say(s, "You have dropped the case against Belmonte Stores. The small shopkeepers had hoped for more.");
  return {};
}
static std::optional<std::string> sue(State &s) {
  Economy &e = s.eco;
  const auto months = [](int weeks) { return std::to_string(-floorInt(-weeks / 4.0)); };
  if (!e.law) return "There is no law to judge by. Pass a competition law first.";
  if (s.week < e.law) return "The court is not ready yet. It opens in " + months(e.law - s.week) + " months.";
  if (e.suit) return "The case is already being heard.";
  if (s.week - e.sued < 48) return "The court will not hear this again yet. Wait " + months(48 - s.week + e.sued) + " more months.";
  if (e.mono < 0.25) return "No firm is large enough to be a danger now.";
  if (e.money.at("state") < SUE_COST) return "The town cannot pay the lawyers.";
  pay(s, "state", "rosa", SUE_COST, "Courts");
  e.suit = Suit{s.week + COURT, chance(s)};
  say(s, "The town takes Belmonte Stores to court. The judges need about six months.");
  return {};
}
Answer actCapital(State &s, const std::string &t) {
  if (t == "law") return {true, law(s)};
  if (t == "drop") return {true, drop(s)};
  if (t == "sue") return {true, sue(s)};
  return {false, {}};
}
} // namespace commcap
