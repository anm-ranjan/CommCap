// World prices, the open market, partners and their tariffs, and what the shops at home buy. From js/rules.js and js/trade.js.
#pragma once
#include "state.hpp"

namespace commcap {
/** Every four weeks: each product has its own booms and slumps */
void worldPrices(State &);
/** What one piece from your factory earns abroad today */
double worldPrice(const State &, const std::string &good);
/** 1 in ordinary times, less in a slump */
double priceNow(const State &, const std::string &good);
double basePrice(const std::string &good);
/** Who makes this good */
std::string makerOf(const std::string &good);
/** Others copy what sells. A product earns less every year after the first, until the factory gets new machines. */
double edge(const State &, const std::string &good);
void exportDuty(State &, const std::string &by, double value);
/** Whether the open market has this good, how your orders and sales move its price, and what a seller in a hurry starts from */
bool isOpen(const std::string &good);
void bought(State &, const std::string &good, double n);
void sold(State &, const std::string &good, double n);
double quickPrice(const State &, const std::string &good, double n);
/** Sells abroad. The maker gets the money, the town its duty, and the price gives way. Returns the ships this brings. */
double exportSale(State &, const std::string &good, double n, bool fetched = false);
/** What one piece costs on the open market when you order n */
double openPrice(const State &, const std::string &good, double n);
/** Once a week: prices calm down and ordered goods arrive */
void market(State &);
/** What a partner asks for one unit today */
double quote(const State &, const std::string &who, const std::string &good);
/** Partners answer your tariffs, learn new trades and run out of old ones */
void develop(State &);
/** Families buy fish, furniture and small engines, from your factories or from the ships */
double homeMarket(State &);
double sellHome(State &, const std::string &good, double cash);
} // namespace commcap
