// Trade deals: how a partner judges an offer, and the ships that come once a month. From js/rules.js and js/trade.js.
#pragma once
#include "state.hpp"

namespace commcap {
struct Reply { bool ok; double score; std::string why; double amount; };
struct Partner { const char *id, *name, *feels; std::array<const char *, 3> wants; }; // feels: the tariff of yours that hurts it
const std::array<Partner, 4> &partners();
/** What a partner looks for, as it says it */
std::string wantText(const std::string &who, const std::string &want);
/** Foreign money that is not free: a reserve, and the next ships */
double promisedFx(const State &);
/** Whether this name is a partner, an offer, and a load that ships of this good carry */
bool isPartner(const std::string &who);
bool isOffer(const std::string &offer);
bool isLoad(const std::string &good, double size);
/** Which of your tariffs this partner feels */
std::string feels(const std::string &who);
std::string partnerName(const std::string &who);
/** The good a partner sells in loads of this size */
std::string goodFor(const State &, const std::string &who, double size);
/** Gain, trust and risk. The answer always names its reason. */
Reply judge(const State &, const std::string &who, double size, const std::string &offer, const std::string &good);
/** Once a month. Returns the goods that crossed the quay. */
double ships(State &);
} // namespace commcap
